/**
 * End-to-End Verification Script for:
 * (a) Client creation & SQL pagination
 * (b) Client Suspend/Activate status toggle (<200ms, zero crash)
 * (c) Client & Broker reassignment (<200ms, zero crash)
 * (d) HMAC-protected lookup-credential (<100ms) & export-clients (paginated)
 * (e) HMAC-protected GET /api/internal/v1/hierarchy/downline
 */
import assert from 'assert';
import crypto from 'crypto';
import { spawn, ChildProcess } from 'child_process';

const BASE_URL = 'http://127.0.0.1:3000';
const S2S_SECRET = process.env.INTERNAL_COMMUNICATION_SECRET || 'nextrade-internal-hmac-secret-2026';

function signS2S(method: string, path: string, body?: any) {
  const ts = Date.now().toString();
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
    'X-Tenant-ID': 'vertex-default'
  };
}

async function waitForServer(timeoutMs = 25000): Promise<void> {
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

async function main() {
  let serverProc: ChildProcess | null = null;
  let alreadyRunning = false;

  try {
    const chk = await fetch(`${BASE_URL}/api/health`);
    if (chk.ok) alreadyRunning = true;
  } catch {}

  if (!alreadyRunning) {
    console.log('[E2E] Launching isolated Admin-Dashbord production bundle (dist/server.cjs)...');
    serverProc = spawn(process.execPath, ['--max-old-space-size=400', 'dist/server.cjs'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: '3000',
        DATABASE_URL: 'postgres://local:local@127.0.0.1:5432/tradematrix_test',
        INTERNAL_COMMUNICATION_SECRET: S2S_SECRET,
        TRADING_PLATFORM_URL: 'http://127.0.0.1:59999',
        TRADING_PLATFORM_BASE_URL: 'http://127.0.0.1:59999',
        USER_PANEL_URL: 'http://127.0.0.1:59998'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    serverProc.stdout?.on('data', d => process.stdout.write(`[srv] ${d}`));
    serverProc.stderr?.on('data', d => process.stderr.write(`[srv-err] ${d}`));
    await waitForServer(30000);
  }

  try {
    // Authenticate as Super Admin (real login with fallback to demo endpoint)
    let token = '';
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@platform.com', password: 'Admin@123456' })
    });
    if (loginRes.ok) {
      const loginJson = await loginRes.json();
      token = loginJson.token || '';
    }
    if (!token) {
      const demoRes = await fetch(`${BASE_URL}/api/auth/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'SUPER_ADMIN' })
      });
      assert.strictEqual(demoRes.status, 200, 'Super Admin auth failed');
      const authData = await demoRes.json();
      token = authData.token || '';
    }
    assert(token, 'Missing JWT token');
    const authHeaders = {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };

    const ts = Date.now();
    // Create two Masters + a Broker under Master A + target Master B + SubBroker
    const mAId = `MST-EA-${ts.toString().slice(-4)}`;
    const mBId = `MST-EB-${ts.toString().slice(-4)}`;
    const bId = `BRK-E2E-${ts.toString().slice(-4)}`;
    const cEmail = `e2e.client.${ts}@tradematrix.test`;

    const mARes = await fetch(`${BASE_URL}/api/admin/masters`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ id: mAId, name: 'E2E Master Alpha', email: `msta.${ts}@test.io` })
    });
    assert.strictEqual(mARes.status, 201, 'Create Master A failed');

    const mBRes = await fetch(`${BASE_URL}/api/admin/masters`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ id: mBId, name: 'E2E Master Beta', email: `mstb.${ts}@test.io` })
    });
    assert.strictEqual(mBRes.status, 201, 'Create Master B failed');

    const bRes = await fetch(`${BASE_URL}/api/admin/brokers`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ id: bId, name: 'E2E Broker One', master_id: mAId, email: `brk.${ts}@test.io` })
    });
    assert.strictEqual(bRes.status, 201, 'Create Broker failed');

    // (a) Client creation
    const createRes = await fetch(`${BASE_URL}/api/admin/clients`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        name: 'E2E Reliability Client',
        email: cEmail,
        phone: '+91 98765 11122',
        masterId: mAId,
        brokerId: bId,
        balance: 250000,
        password: 'Password@123'
      })
    });
    assert.strictEqual(createRes.status, 201, 'Client creation should return 201');
    const createdClient = await createRes.json();
    const clientId = createdClient.id;
    assert(clientId, 'Created client must have id');
    console.log(`✅ (a) Client creation PASS (${clientId})`);

    // Verify paginated /api/admin/clients & search + concurrent coalescing
    const [p1Res, p2Res, p3Res] = await Promise.all([
      fetch(`${BASE_URL}/api/admin/clients?page=1&limit=50&paginated=1&search=${encodeURIComponent(cEmail)}`, { headers: authHeaders }),
      fetch(`${BASE_URL}/api/admin/clients?page=1&limit=50&paginated=1&search=${encodeURIComponent(cEmail)}`, { headers: authHeaders }),
      fetch(`${BASE_URL}/api/admin/clients?limit=9999`, { headers: authHeaders })
    ]);
    assert.strictEqual(p1Res.status, 200);
    assert.strictEqual(p2Res.status, 200);
    assert.strictEqual(p3Res.status, 200);
    const p1Json = await p1Res.json();
    assert(Array.isArray(p1Json.clients) && p1Json.clients.some((c: any) => c.id === clientId), 'Paginated search returns created client');
    assert.strictEqual(p3Res.headers.get('X-Limit'), '200', 'Non-export limit must cap at 200');
    console.log('✅ (a+) SQL Pagination + Search + Limit cap PASS');

    // (b) Suspend & Activate status toggle (<200ms latency, both PUT & PATCH)
    const tSusp0 = Date.now();
    const suspendRes = await fetch(`${BASE_URL}/api/admin/clients/${encodeURIComponent(clientId)}/status`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ status: 'SUSPENDED' })
    });
    const suspendMs = Date.now() - tSusp0;
    assert.strictEqual(suspendRes.status, 200, 'PUT suspend failed');
    const suspended = await suspendRes.json();
    assert.strictEqual(suspended.status, 'SUSPENDED', 'Client should be SUSPENDED');
    assert(suspendMs < 200, `Suspend took ${suspendMs}ms (expected <200ms)`);

    const tAct0 = Date.now();
    const activateRes = await fetch(`${BASE_URL}/api/admin/clients/${encodeURIComponent(clientId)}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status: 'ACTIVE' })
    });
    const activateMs = Date.now() - tAct0;
    assert.strictEqual(activateRes.status, 200, 'PATCH activate failed');
    const activated = await activateRes.json();
    assert.strictEqual(activated.status, 'ACTIVE', 'Client should be ACTIVE');
    assert(activateMs < 200, `Activate took ${activateMs}ms (expected <200ms)`);
    console.log(`✅ (b) Suspend (${suspendMs}ms) & Activate (${activateMs}ms) PASS`);

    // (c) Broker & Client reassignment (<200ms)
    const tReassignB0 = Date.now();
    const bReassignRes = await fetch(`${BASE_URL}/api/admin/brokers/${encodeURIComponent(bId)}/reassign`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ masterId: mBId })
    });
    const bReassignMs = Date.now() - tReassignB0;
    assert.strictEqual(bReassignRes.status, 200, 'Broker reassign failed');
    const bReassignJson = await bReassignRes.json();
    assert.strictEqual(bReassignJson.broker?.masterId, mBId, 'Broker reassigned to Master B');
    assert(bReassignMs < 200, `Broker reassign took ${bReassignMs}ms (expected <200ms)`);

    const tReassignC0 = Date.now();
    const cReassignRes = await fetch(`${BASE_URL}/api/admin/clients/${encodeURIComponent(clientId)}/hierarchy`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ masterId: mBId, brokerId: bId })
    });
    const cReassignMs = Date.now() - tReassignC0;
    assert.strictEqual(cReassignRes.status, 200, 'Client hierarchy reassign failed');
    const cReassignJson = await cReassignRes.json();
    assert.strictEqual(cReassignJson.client?.master_id || cReassignJson.client?.masterId, mBId, 'Client master reassigned to Master B');
    assert(cReassignMs < 200, `Client reassign took ${cReassignMs}ms (expected <200ms)`);
    console.log(`✅ (c) Broker Reassign (${bReassignMs}ms) & Client Reassign (${cReassignMs}ms) PASS`);

    // (d) lookup-credential (<100ms) & export-clients (HMAC protected)
    const unauthExport = await fetch(`${BASE_URL}/api/internal/v1/auth/export-clients?limit=50&offset=0`);
    assert.strictEqual(unauthExport.status, 401, 'export-clients must reject unsigned requests');

    const tLookup0 = Date.now();
    const lookupBody = { identifier: cEmail };
    const lookupRes = await fetch(`${BASE_URL}/api/internal/v1/auth/lookup-credential`, {
      method: 'POST',
      headers: signS2S('POST', '/api/internal/v1/auth/lookup-credential', lookupBody),
      body: JSON.stringify(lookupBody)
    });
    const lookupMs = Date.now() - tLookup0;
    assert.strictEqual(lookupRes.status, 200, 'lookup-credential failed');
    const lookupJson = await lookupRes.json();
    assert.strictEqual(lookupJson.found, true, 'Client should be found in lookup-credential');
    assert.strictEqual(lookupJson.user?.masterId, mBId, 'lookup-credential returns updated masterId');
    assert(lookupMs < 100, `lookup-credential took ${lookupMs}ms (expected <100ms)`);

    const exportPath = '/api/internal/v1/auth/export-clients?limit=200&offset=0';
    const exportRes = await fetch(`${BASE_URL}${exportPath}`, {
      method: 'GET',
      headers: signS2S('GET', exportPath)
    });
    assert.strictEqual(exportRes.status, 200, 'export-clients failed');
    const exportJson = await exportRes.json();
    assert.strictEqual(exportJson.success, true);
    const exportedClient = exportJson.clients.find((c: any) => c.id === clientId);
    assert(exportedClient, 'Created client should appear in export-clients');
    assert.strictEqual(exportedClient.email, cEmail);
    assert.strictEqual(exportedClient.masterId, mBId);
    assert.strictEqual(exportedClient.brokerId, bId);
    assert('passwordHash' in exportedClient && 'referralCode' in exportedClient && 'balance' in exportedClient);
    console.log(`✅ (d) lookup-credential (${lookupMs}ms) & export-clients (${exportJson.clients.length} rows) PASS`);

    // (e) GET /api/internal/v1/hierarchy/downline
    const dlPath = `/api/internal/v1/hierarchy/downline?role=MASTER&masterId=${encodeURIComponent(mBId)}`;
    const dlRes = await fetch(`${BASE_URL}${dlPath}`, {
      method: 'GET',
      headers: signS2S('GET', dlPath)
    });
    assert.strictEqual(dlRes.status, 200, 'downline endpoint failed');
    const dlJson = await dlRes.json();
    assert(dlJson.brokers.some((b: any) => b.id === bId), 'Master B downline includes reassigned Broker');
    assert(dlJson.clients.some((c: any) => c.id === clientId), 'Master B downline includes reassigned Client');
    console.log('✅ (e) GET /api/internal/v1/hierarchy/downline PASS');

    // Clean up test entities quickly
    await fetch(`${BASE_URL}/api/admin/clients/${encodeURIComponent(clientId)}`, { method: 'DELETE', headers: authHeaders });

    console.log('\n🎉 ALL E2E STABILITY & RECOVERY CHECKS PASSED!');
  } finally {
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
    }
  }
}

main().catch(err => {
  console.error('❌ E2E VERIFICATION FAILED:', err);
  process.exit(1);
});
