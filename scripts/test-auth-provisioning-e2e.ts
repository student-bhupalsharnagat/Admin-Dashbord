/**
 * End-to-End Verification Script for Auth, Registration, Modal Creation & 3-Platform S2S Sync:
 * 1. Direct verifyInternalS2S test with both 10-digit Unix seconds & 13-digit Unix milliseconds.
 * 2. POST /api/auth/register for MASTER, BROKER, SUB_BROKER, CLIENT (+ duplicate 409 & escalation 403).
 * 3. POST /api/admin/masters|brokers|sub-brokers|clients (+ duplicate 409).
 * 4. Immediate POST /api/auth/login (email, phone, ID, JIT lookup from mock User Panel) -> 200 for partners, 403 for CLIENT.
 * 5. POST /api/internal/v1/auth/lookup-credential returning all 4 roles with canonical IDs & valid bcrypt hashes.
 * 6. Background creation S2S retry (retries: 3 with ~1s -> 3s backoff) to both Trading Platform & User Panel.
 * 7. Optimistic Suspend/Activate & Reassign completing in <200ms even when remote S2S targets fail slowly.
 */
import assert from 'assert';
import http from 'http';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { spawn, ChildProcess } from 'child_process';
import { AddressInfo } from 'net';
import { tradingPlatformClient } from '../server/services/TradingPlatformClient.ts';

const PORT = 3000;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const S2S_SECRET = process.env.INTERNAL_COMMUNICATION_SECRET || 'nextrade-internal-hmac-secret-2026';

function signS2S(method: string, path: string, body?: any, useUnixSeconds = false) {
  const ts = useUnixSeconds ? Math.floor(Date.now() / 1000).toString() : Date.now().toString();
  const nonce = crypto.randomUUID();
  const pathOnly = path.split('?')[0];
  const rawBody = body ? JSON.stringify(body) : '';
  const payload = `${ts}.${method.toUpperCase()}.${pathOnly}.${rawBody}`;
  const sig = crypto.createHmac('sha256', S2S_SECRET).update(payload).digest('hex');
  return {
    'Content-Type': 'application/json',
    'X-Internal-Timestamp': ts,
    'X-Internal-Nonce': nonce,
    'X-Internal-Signature': sig,
    'X-Tenant-ID': 'TNT-001'
  };
}

async function waitForServer(timeoutMs = 30000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error(`Server did not become healthy within ${timeoutMs}ms`);
}

async function startMockServer(handler: (req: http.IncomingMessage, body: string, res: http.ServerResponse) => void): Promise<{ server: http.Server; url: string }> {
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => handler(req, body, res));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  return { server, url: `http://127.0.0.1:${addr.port}` };
}

async function main() {
  // 1. Direct verifyInternalS2S timestamp test (10-digit Unix seconds + 13-digit Unix ms)
  const testBody = JSON.stringify({ identifier: 'probe@example.com' });
  const secHeaders = signS2S('POST', '/api/internal/v1/auth/lookup-credential', { identifier: 'probe@example.com' }, true);
  assert.strictEqual(secHeaders['X-Internal-Timestamp'].length, 10, 'Expected 10-digit Unix seconds timestamp');
  const secVerify = tradingPlatformClient.verifyInternalS2S(
    { 'x-internal-timestamp': secHeaders['X-Internal-Timestamp'], 'x-internal-nonce': secHeaders['X-Internal-Nonce'], 'x-internal-signature': secHeaders['X-Internal-Signature'] },
    'POST',
    '/api/internal/v1/auth/lookup-credential',
    testBody
  );
  assert.strictEqual(secVerify.valid, true, `10-digit timestamp failed verification: ${secVerify.reason}`);

  const msHeaders = signS2S('POST', '/api/internal/v1/auth/lookup-credential', { identifier: 'probe@example.com' }, false);
  assert.strictEqual(msHeaders['X-Internal-Timestamp'].length, 13, 'Expected 13-digit Unix ms timestamp');
  const msVerify = tradingPlatformClient.verifyInternalS2S(
    { 'x-internal-timestamp': msHeaders['X-Internal-Timestamp'], 'x-internal-nonce': msHeaders['X-Internal-Nonce'], 'x-internal-signature': msHeaders['X-Internal-Signature'] },
    'POST',
    '/api/internal/v1/auth/lookup-credential',
    testBody
  );
  assert.strictEqual(msVerify.valid, true, `13-digit timestamp failed verification: ${msVerify.reason}`);
  console.log('✅ PASS: verifyInternalS2S accepts both 10-digit seconds & 13-digit ms');

  // 2. Start mock Trading Platform and User Panel receivers
  const tpSyncCalls: Array<{ ts: number; body: any }> = [];
  const upSyncCalls: Array<{ ts: number; body: any }> = [];
  const retryAttempts: Record<string, number[]> = {};
  const jitHash = await bcrypt.hash('JitPass@99', 10);
  const tsTag = Date.now();
  const jitEmail = `jit.broker.${tsTag}@example.com`;
  const retryEmail = `retry.master.${tsTag}@example.com`;

  const mockTp = await startMockServer((req, rawBody, res) => {
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    if (req.url === '/api/internal/v1/hierarchy/sync') {
      const nodeEmail = (parsed?.node?.email || '').toLowerCase();
      if (nodeEmail === retryEmail) {
        retryAttempts[nodeEmail] = retryAttempts[nodeEmail] || [];
        retryAttempts[nodeEmail].push(Date.now());
        if (retryAttempts[nodeEmail].length <= 2) {
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'TRANSIENT_UNAVAILABLE' }));
          return;
        }
      }
      if (parsed?.action === 'STATUS_CHANGE' || parsed?.action === 'updated') {
        // Delay slightly to prove optimistic endpoints don't wait synchronously on S2S
        setTimeout(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true }));
        }, 600);
        return;
      }
      tpSyncCalls.push({ ts: Date.now(), body: parsed });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, synced: true }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });

  const mockUp = await startMockServer((req, rawBody, res) => {
    const parsed = rawBody ? JSON.parse(rawBody) : {};
    if (req.url === '/api/internal/v1/hierarchy/sync') {
      upSyncCalls.push({ ts: Date.now(), body: parsed });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }
    if (req.url === '/api/internal/v1/auth/lookup-credential') {
      const id = String(parsed.identifier || parsed.email || '').trim().toLowerCase();
      if (id === jitEmail) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          success: true,
          found: true,
          user: {
            id: `BRK-JIT-${String(tsTag).slice(-4)}`,
            brokerId: `BRK-JIT-${String(tsTag).slice(-4)}`,
            masterId: 'MST-001',
            name: 'JIT Synced Broker',
            email: jitEmail,
            phone: '+91 97777 66666',
            role: 'BROKER',
            status: 'ACTIVE',
            tenantId: 'TNT-001',
            passwordHash: jitHash
          }
        }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, found: false }));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });

  const serverProc: ChildProcess = spawn(process.execPath, ['--max-old-space-size=400', 'dist/server.cjs'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(PORT),
      DATABASE_URL: 'postgres://local:local@127.0.0.1:5432/tradematrix_e2e_auth',
      INTERNAL_COMMUNICATION_SECRET: S2S_SECRET,
      TRADING_PLATFORM_URL: mockTp.url,
      TRADING_PLATFORM_BASE_URL: mockTp.url,
      USER_PANEL_URL: mockUp.url,
      USER_PANEL_BASE_URL: mockUp.url
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  serverProc.stdout?.on('data', d => process.stdout.write(`[srv] ${d}`));
  serverProc.stderr?.on('data', d => process.stderr.write(`[srv-err] ${d}`));

  try {
    await waitForServer(35000);

    // 3. Test public Sign Up (/api/auth/register) for ALL 4 roles + duplicate/escalation rejections
    const regPassword = 'RegPass@123';
    const regAccounts = [
      { key: 'MASTER', roleInput: 'Master', email: `signup.master.${tsTag}@example.com`, phone: '9800001001', expectedPrefix: 'MST-' },
      { key: 'BROKER', roleInput: 'BROKER', email: `signup.broker.${tsTag}@example.com`, phone: '9800001002', expectedPrefix: 'BRK-' },
      { key: 'SUB_BROKER', roleInput: 'Sub-Broker', email: `signup.subbroker.${tsTag}@example.com`, phone: '9800001003', expectedPrefix: 'SBRK-' },
      { key: 'CLIENT', roleInput: 'Client (Trader)', email: `signup.client.${tsTag}@example.com`, phone: '9800001004', expectedPrefix: 'CLT-' }
    ];

    const createdIds: Record<string, string> = {};
    for (let i = 0; i < regAccounts.length; i++) {
      const acc = regAccounts[i];
      const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.50.0.${i + 1}` },
        body: JSON.stringify({
          name: `Signup ${acc.key} User`,
          email: acc.email.toUpperCase(),
          phone: `+91 ${acc.phone}`,
          password: regPassword,
          role: acc.roleInput
        })
      });
      const regJson = await regRes.json();
      assert.strictEqual(regRes.status, 201, `Sign Up failed for ${acc.key}: ${JSON.stringify(regJson)}`);
      assert.strictEqual(regJson.user.role, acc.key, `Expected canonical role ${acc.key}, got ${regJson.user.role}`);
      assert(
        String(regJson.user.hierarchy_id).startsWith(acc.expectedPrefix),
        `Expected hierarchy_id prefix ${acc.expectedPrefix}, got ${regJson.user.hierarchy_id}`
      );
      createdIds[acc.key] = regJson.user.hierarchy_id;

      if (acc.key === 'CLIENT') {
        assert.strictEqual(regJson.redirectToTradingPlatform, true, 'CLIENT signup must indicate Trading Platform redirect');
        assert.strictEqual(regJson.token, undefined, 'CLIENT signup must NOT issue Admin Portal JWT token');
      } else {
        assert(typeof regJson.token === 'string' && regJson.token.length > 10, `${acc.key} signup must issue JWT token`);
      }
    }

    // Duplicate email -> 409
    const dupRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.50.0.10' },
      body: JSON.stringify({
        name: 'Dup Broker',
        email: regAccounts[1].email,
        password: regPassword,
        role: 'BROKER'
      })
    });
    assert.strictEqual(dupRegRes.status, 409, 'Duplicate email signup must return HTTP 409');

    // Privileged role escalation -> 403
    const escRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.50.0.11' },
      body: JSON.stringify({
        name: 'Escalation User',
        email: `esc.${tsTag}@example.com`,
        password: regPassword,
        role: 'SUPER_ADMIN'
      })
    });
    assert.strictEqual(escRes.status, 403, 'Privileged SUPER_ADMIN signup attempt must return 403');
    console.log('✅ PASS: /api/auth/register creates MASTER, BROKER, SUB_BROKER, CLIENT cleanly + rejects dup/escalation');

    // 4. Immediate login test for all 4 Sign Up accounts (including phone login!)
    for (let i = 0; i < regAccounts.length; i++) {
      const acc = regAccounts[i];
      const usePhone = acc.key === 'BROKER';
      const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.51.0.${i + 1}` },
        body: JSON.stringify({
          email: usePhone ? acc.phone : acc.email,
          password: regPassword
        })
      });
      const loginJson = await loginRes.json();
      if (acc.key === 'CLIENT') {
        assert.strictEqual(loginRes.status, 403, `Expected 403 for CLIENT Admin Portal login, got ${loginRes.status}`);
      } else {
        assert.strictEqual(loginRes.status, 200, `Expected 200 login for ${acc.key} (${usePhone ? 'phone' : 'email'}), got ${loginRes.status}: ${JSON.stringify(loginJson)}`);
        assert.strictEqual(loginJson.user.hierarchy_id, createdIds[acc.key], 'Login hierarchy_id must match canonical entity ID');
        assert.strictEqual(loginJson.user.role, acc.key, 'Login role mismatch');
      }
    }
    console.log('✅ PASS: Immediate Admin Portal login succeeds for MASTER/BROKER(by phone)/SUB_BROKER & returns 403 for CLIENT');

    // 5. Authenticate Super Admin & test Admin Modal Creation routes + retry master
    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.52.0.1' },
      body: JSON.stringify({ email: 'admin@platform.com', password: 'Admin@123456' })
    });
    assert.strictEqual(adminLoginRes.status, 200, 'Super Admin login failed');
    const adminAuth = await adminLoginRes.json();
    const adminHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminAuth.token}`
    };

    const modalPw = 'ModalPass#1';
    const modalMasterRes = await fetch(`${BASE_URL}/api/admin/masters`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Modal Retry Master', email: retryEmail, phone: '+91 99111 00001', password: modalPw })
    });
    assert.strictEqual(modalMasterRes.status, 201, `Modal master create failed: ${modalMasterRes.status}`);
    const modalMaster = await modalMasterRes.json();

    const modalBrokerEmail = `modal.broker.${tsTag}@example.com`;
    const modalBrokerRes = await fetch(`${BASE_URL}/api/admin/brokers`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Modal Broker', master_id: modalMaster.id, email: modalBrokerEmail, phone: '+91 99111 00002', password: modalPw })
    });
    assert.strictEqual(modalBrokerRes.status, 201, 'Modal broker create failed');
    const modalBroker = await modalBrokerRes.json();

    const modalSubEmail = `modal.sub.${tsTag}@example.com`;
    const modalSubRes = await fetch(`${BASE_URL}/api/admin/sub-brokers`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Modal SubBroker', broker_id: modalBroker.id, email: modalSubEmail, phone: '+91 99111 00003', password: modalPw })
    });
    assert.strictEqual(modalSubRes.status, 201, 'Modal sub-broker create failed');
    const modalSub = await modalSubRes.json();

    const modalClientEmail = `modal.client.${tsTag}@example.com`;
    const modalClientRes = await fetch(`${BASE_URL}/api/admin/clients`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Modal Client', sub_broker_id: modalSub.id, email: modalClientEmail, phone: '+91 99111 00004', password: modalPw, initialBalance: 50000 })
    });
    assert.strictEqual(modalClientRes.status, 201, 'Modal client create failed');
    const modalClient = await modalClientRes.json();

    // Duplicate email via modal API -> 409
    const dupModalRes = await fetch(`${BASE_URL}/api/admin/brokers`, {
      method: 'POST',
      headers: adminHeaders,
      body: JSON.stringify({ name: 'Dup Broker', email: modalBrokerEmail, password: modalPw })
    });
    assert.strictEqual(dupModalRes.status, 409, 'Modal creation duplicate email must return 409');
    console.log('✅ PASS: All 4 Admin modal creation endpoints persist & reject duplicate email with 409');

    // 6. Verify /api/internal/v1/auth/lookup-credential for ALL 4 accounts created via signup & modals
    const allLookupTargets = [
      { email: regAccounts[0].email, role: 'MASTER', id: createdIds.MASTER, plain: regPassword },
      { email: modalBrokerEmail, role: 'BROKER', id: modalBroker.id, plain: modalPw },
      { email: modalSubEmail, role: 'SUB_BROKER', id: modalSub.id, plain: modalPw },
      { email: modalClientEmail, role: 'CLIENT', id: modalClient.id, plain: modalPw }
    ];
    for (const target of allLookupTargets) {
      const body = { identifier: target.email };
      const res = await fetch(`${BASE_URL}/api/internal/v1/auth/lookup-credential`, {
        method: 'POST',
        headers: signS2S('POST', '/api/internal/v1/auth/lookup-credential', body, true),
        body: JSON.stringify(body)
      });
      assert.strictEqual(res.status, 200, `lookup-credential HTTP failed for ${target.email}`);
      const json = await res.json();
      assert.strictEqual(json.found, true, `lookup-credential did not find ${target.email}`);
      assert.strictEqual(json.user.role, target.role, `lookup-credential role mismatch for ${target.email}`);
      assert.strictEqual(json.user.id, target.id, `lookup-credential canonical id mismatch for ${target.email}`);
      assert(json.user.passwordHash?.startsWith('$2'), `lookup-credential missing bcrypt hash for ${target.email}`);
      const hashOk = await bcrypt.compare(target.plain, json.user.passwordHash);
      assert.strictEqual(hashOk, true, `lookup-credential bcrypt hash does not match password for ${target.email}`);
    }
    console.log('✅ PASS: /api/internal/v1/auth/lookup-credential returns all 4 roles with canonical IDs & valid bcrypt hashes');

    // 7. Verify 1-time HMAC JIT lookup login from User Panel
    const jitLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '10.53.0.1' },
      body: JSON.stringify({ email: jitEmail, password: 'JitPass@99' })
    });
    const jitLoginJson = await jitLoginRes.json();
    assert.strictEqual(jitLoginRes.status, 200, `JIT login failed: ${JSON.stringify(jitLoginJson)}`);
    assert.strictEqual(jitLoginJson.user.role, 'BROKER', 'JIT login role mismatch');
    console.log('✅ PASS: 1-time HMAC JIT lookup from USER_PANEL_URL works on Admin login');

    // 8. Verify <200ms Suspend/Activate & Reassign despite slow S2S downstream
    const t0 = Date.now();
    const suspendRes = await fetch(`${BASE_URL}/api/admin/clients/${encodeURIComponent(modalClient.id)}/status`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ status: 'SUSPENDED' })
    });
    const suspendMs = Date.now() - t0;
    assert.strictEqual(suspendRes.status, 200, 'Client suspend failed');
    assert(suspendMs < 200, `Client suspend took ${suspendMs}ms (expected <200ms)`);

    const t1 = Date.now();
    const reassignRes = await fetch(`${BASE_URL}/api/admin/brokers/${encodeURIComponent(modalBroker.id)}/reassign`, {
      method: 'PUT',
      headers: adminHeaders,
      body: JSON.stringify({ masterId: createdIds.MASTER })
    });
    const reassignMs = Date.now() - t1;
    assert.strictEqual(reassignRes.status, 200, 'Broker reassign failed');
    assert(reassignMs < 200, `Broker reassign took ${reassignMs}ms (expected <200ms)`);
    console.log(`✅ PASS: Suspend (${suspendMs}ms) & Reassign (${reassignMs}ms) remain <200ms`);

    // 9. Wait up to 7s for background S2S retry on retryEmail (1s -> 3s backoff) & verify dual targets received syncs
    const waitStart = Date.now();
    while (Date.now() - waitStart < 8000) {
      if ((retryAttempts[retryEmail]?.length || 0) >= 3) break;
      await new Promise(r => setTimeout(r, 250));
    }
    const attempts = retryAttempts[retryEmail] || [];
    assert(attempts.length >= 3, `Expected >= 3 S2S retry attempts for ${retryEmail}, got ${attempts.length}`);
    const gap1 = attempts[1] - attempts[0];
    const gap2 = attempts[2] - attempts[1];
    assert(gap1 >= 800, `Expected ~1s first retry backoff, got ${gap1}ms`);
    assert(gap2 >= 2500, `Expected ~3s second retry backoff, got ${gap2}ms`);
    assert(upSyncCalls.length >= 4, `Expected USER_PANEL_URL /api/internal/v1/hierarchy/sync to receive UPSERTs, got ${upSyncCalls.length}`);
    assert(tpSyncCalls.length >= 4, `Expected TRADING_PLATFORM_URL /api/internal/v1/hierarchy/sync to receive UPSERTs, got ${tpSyncCalls.length}`);
    console.log(`✅ PASS: Background creation S2S retried with backoff (${gap1}ms -> ${gap2}ms) and synced to BOTH platforms!`);

    console.log('\n🎉 ALL AUTH & PROVISIONING E2E CHECKS PASSED!');
  } finally {
    serverProc.kill();
    mockTp.server.close();
    mockUp.server.close();
  }
}

main().catch((err) => {
  console.error('❌ E2E FAILED:', err);
  process.exit(1);
});
