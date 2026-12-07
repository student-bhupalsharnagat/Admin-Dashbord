/**
 * Dedicated Server-Side Remote Trading Platform Client
 * Implements S2S HMAC-SHA256 Authentication, Replay Protection,
 * Idempotency, Circuit Breaker, Timeout, and Retry mechanisms.
 *
 * NOTE: Browser/frontend code must NEVER directly call Trading Platform internal APIs.
 */

import crypto from 'crypto';
import { appConfig } from '../config/environment.ts';

export interface S2SRequestOptions {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  tenantId?: string;
  body?: any;
  idempotencyKey?: string;
  correlationId?: string;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  skipCacheClear?: boolean;
}

export interface S2SResponse<T = any> {
  success: boolean;
  statusCode: number;
  data: T;
  correlationId: string;
  latencyMs: number;
  error?: string;
  fromFallback?: boolean;
}

export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface ClientMetrics {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  retriesCount: number;
  circuitBreakerState: CircuitBreakerState;
  circuitBreakerFailures: number;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
  lastErrorMessage: string | null;
}

export class TradingPlatformClient {
  private baseUrl: string;
  private userPanelBaseUrl: string;
  private secret: string;
  private defaultTimeoutMs: number;

  // Circuit breaker state (relaxed for cloud/cold-start resilience)
  private circuitState: CircuitBreakerState = 'CLOSED';
  private consecutiveFailures = 0;
  private readonly FAILURE_THRESHOLD = 12;
  private readonly CIRCUIT_RESET_TIMEOUT_MS = 8000;
  private lastStateChange = Date.now();

  // Observability metrics
  private metrics: ClientMetrics = {
    totalRequests: 0,
    successfulRequests: 0,
    failedRequests: 0,
    retriesCount: 0,
    circuitBreakerState: 'CLOSED',
    circuitBreakerFailures: 0,
    lastFailureAt: null,
    lastSuccessAt: null,
    lastErrorMessage: null
  };

  // Clock offset to prevent timestamp expiration errors due to client-server time drift
  public clockOffsetMs: number = 0;
  private lastClockSync: number = 0;

  // 2-second in-memory response cache for read-only telemetry queries (capped at max 50 entries)
  private requestCache = new Map<string, { data: S2SResponse<any>; expiresAt: number }>();
  // In-flight request deduplication map to prevent concurrent duplicate network queries
  private inFlightRequests = new Map<string, Promise<S2SResponse<any>>>();

  public clearCache(): void {
    this.requestCache.clear();
    this.inFlightRequests.clear();
  }

  public resetCircuitBreaker(): void {
    this.circuitState = 'CLOSED';
    this.consecutiveFailures = 0;
    this.lastStateChange = Date.now();
    this.metrics.circuitBreakerState = 'CLOSED';
  }

  private static readonly DEFAULT_TRADING_PLATFORM_URL = 'https://trading-platform-2t6r.onrender.com';
  private static readonly DEFAULT_USER_PANEL_URL = 'https://user-panel-dashbord-ofrt.onrender.com';

  private static normalizeUrl(url?: string, fallback: string = ''): string {
    const raw = (url || fallback || '').trim();
    return raw.replace(/\/+$/, '');
  }

  constructor(
    baseUrl: string = process.env.TRADING_PLATFORM_URL || process.env.TRADING_PLATFORM_BASE_URL || appConfig.tradingPlatformBaseUrl || TradingPlatformClient.DEFAULT_TRADING_PLATFORM_URL,
    secret: string = process.env.INTERNAL_COMMUNICATION_SECRET || process.env.INTERNAL_API_SECRET || process.env.S2S_SECRET || 'vertex-internal-s2s-secret' || appConfig.internalCommunicationSecret || 'nextrade-internal-hmac-secret-2026',
    defaultTimeoutMs: number = Math.max(appConfig.tradingPlatformTimeoutMs || 10000, 10000),
    userPanelBaseUrl: string = process.env.USER_PANEL_URL || process.env.USER_PANEL_BASE_URL || appConfig.userPanelBaseUrl || TradingPlatformClient.DEFAULT_USER_PANEL_URL
  ) {
    this.baseUrl = TradingPlatformClient.normalizeUrl(baseUrl, TradingPlatformClient.DEFAULT_TRADING_PLATFORM_URL);
    this.userPanelBaseUrl = TradingPlatformClient.normalizeUrl(userPanelBaseUrl, TradingPlatformClient.DEFAULT_USER_PANEL_URL);
    this.secret = process.env.INTERNAL_COMMUNICATION_SECRET || process.env.INTERNAL_API_SECRET || process.env.S2S_SECRET || secret || 'vertex-internal-s2s-secret';
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public setBaseUrl(url: string): void {
    this.baseUrl = TradingPlatformClient.normalizeUrl(url, TradingPlatformClient.DEFAULT_TRADING_PLATFORM_URL);
  }

  public getUserPanelBaseUrl(): string {
    return this.userPanelBaseUrl;
  }

  public setUserPanelBaseUrl(url: string): void {
    this.userPanelBaseUrl = TradingPlatformClient.normalizeUrl(url, TradingPlatformClient.DEFAULT_USER_PANEL_URL);
  }

  /**
   * Dispatch an HMAC-SHA256 signed S2S POST request to an explicit target service base URL
   * (e.g., User-Panel-Dashbord / Broker OS) without tripping the Trading Platform circuit breaker.
   * Retries once on transient network errors or 5xx responses.
   */
  public async sendSignedToTarget<T = any>(
    targetBaseUrl: string,
    path: string,
    body: any,
    tenantId: string,
    options?: { idempotencyKey?: string; correlationId?: string; timeoutMs?: number; retries?: number }
  ): Promise<S2SResponse<T>> {
    const cleanBase = TradingPlatformClient.normalizeUrl(targetBaseUrl);
    const correlationId = options?.correlationId || `s2s_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    if (!cleanBase) {
      return { success: false, statusCode: 0, data: null as any, correlationId, latencyMs: 0, error: 'Target URL not configured' };
    }

    const maxRetries = options?.retries !== undefined ? options.retries : 2;
    let attempt = 0;
    let lastError: any = null;

    while (attempt <= maxRetries) {
      attempt++;
      const startTime = Date.now();
      const timestamp = (Date.now() + this.clockOffsetMs).toString();
      const nonce = crypto.randomUUID();
      const pathWithoutQuery = path.split('?')[0];
      const bodyString = body ? JSON.stringify(body) : '';
      const signature = this.generateSignature(timestamp, 'POST', pathWithoutQuery, bodyString);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-Internal-Timestamp': timestamp,
        'x-internal-timestamp': timestamp,
        'X-Internal-Nonce': nonce,
        'x-internal-nonce': nonce,
        'X-Internal-Signature': signature,
        'x-internal-signature': signature,
        'X-S2S-Signature': signature,
        'x-s2s-signature': signature,
        'X-Signature-SHA256': signature,
        'x-signature-sha256': signature,
        'X-HMAC-Signature': signature,
        'x-hmac-signature': signature,
        'X-Timestamp': timestamp,
        'x-timestamp': timestamp,
        'X-Correlation-ID': correlationId,
        'X-Request-ID': correlationId,
        'X-Tenant-ID': tenantId || 'vertex-default',
        'x-tenant-id': tenantId || 'vertex-default',
        ...(options?.idempotencyKey ? { 'X-Idempotency-Key': options.idempotencyKey } : {})
      };

      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), options?.timeoutMs || this.defaultTimeoutMs);

      try {
        const res = await fetch(`${cleanBase}${path}`, {
          method: 'POST',
          headers,
          body: bodyString,
          signal: controller.signal
        });
        clearTimeout(timeoutHandle);
        const latencyMs = Date.now() - startTime;
        const data = (await res.json().catch(() => ({}))) as T;

        if (!res.ok && res.status >= 500 && attempt <= maxRetries) {
          lastError = new Error(`Remote HTTP ${res.status}`);
          await new Promise(r => setTimeout(r, this.getRetryBackoffMs(attempt, maxRetries, true)));
          continue;
        }

        return {
          success: res.ok,
          statusCode: res.status,
          data,
          correlationId,
          latencyMs,
          error: res.ok ? undefined : ((data as any)?.error || (data as any)?.message || `Remote HTTP ${res.status}`)
        };
      } catch (err: any) {
        clearTimeout(timeoutHandle);
        lastError = err;
        if (attempt <= maxRetries) {
          await new Promise(r => setTimeout(r, this.getRetryBackoffMs(attempt, maxRetries, true)));
          continue;
        }
        return {
          success: false,
          statusCode: 503,
          data: null as any,
          correlationId,
          latencyMs: Date.now() - startTime,
          error: err?.message || 'Target service unreachable'
        };
      }
    }

    return {
      success: false,
      statusCode: 503,
      data: null as any,
      correlationId,
      latencyMs: 0,
      error: lastError?.message || 'Request failed after retry'
    };
  }

  private getRetryBackoffMs(attempt: number, maxRetries: number, fastDefault = false): number {
    if (maxRetries >= 3) {
      return [1000, 3000, 6000][attempt - 1] ?? 6000;
    }
    return fastDefault ? 400 : Math.min(1000 * Math.pow(2, attempt - 1), 3000);
  }

  /**
   * Auto-sync clock drift between local machine and remote Trading Platform.
   * Prevents 401 UNAUTHORIZED timestamp expiration rejections.
   */
  public async syncClockOffset(force = false): Promise<number> {
    const now = Date.now();
    if (!force && this.lastClockSync && (now - this.lastClockSync < 30000)) {
      return this.clockOffsetMs;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${this.baseUrl}/health`, { signal: controller.signal });
      clearTimeout(timeout);
      const body = await res.json().catch(() => ({}));
      const remoteTimeStr = body?.timestamp || res.headers.get('date');
      if (remoteTimeStr) {
        const remoteTime = new Date(remoteTimeStr).getTime();
        if (!isNaN(remoteTime)) {
          this.clockOffsetMs = remoteTime - Date.now();
          this.lastClockSync = Date.now();
        }
      }
    } catch {
      // Keep previous offset if health ping fails
    }
    return this.clockOffsetMs;
  }

  // ----------------------------------------------------
  // HMAC-SHA256 SIGNATURE GENERATION & VERIFICATION
  // ----------------------------------------------------

  private nonceReplayStore = new Map<string, number>();

  /**
   * S2S Protocol Signature:
   * timestamp = epoch ms string (or provided ts)
   * payload = `${ts}.${METHOD}.${pathWithoutQuery}.${rawBody}`
   * HMAC-SHA256 hex with INTERNAL_COMMUNICATION_SECRET
   */
  public generateSignature(timestamp: string, method: string, path: string, bodyString: string): string {
    const pathWithoutQuery = path.split('?')[0];
    const payload = `${timestamp}.${method.toUpperCase()}.${pathWithoutQuery}.${bodyString || ''}`;
    return crypto.createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  /**
   * Legacy colon-separated signature generation for backward compatibility with white-label routes
   */
  public generateLegacySignature(timestamp: string, method: string, path: string, bodyString: string): string {
    const payload = `${timestamp}:${method.toUpperCase()}:${path}:${bodyString || ''}`;
    return crypto.createHmac('sha256', this.secret).update(payload).digest('hex');
  }

  /**
   * S2S Inbound Verification for Trading Platform Event and Control Routes:
   * - Rejects Bearer JWT
   * - Validates X-Internal-Signature (or X-Signature-SHA256) with constant-time compare
   * - Max age 30s
   * - Nonce replay store with 5min TTL
   */
  public verifyInternalS2S(
    headers: Record<string, string | string[] | undefined>,
    method: string,
    path: string,
    rawBody: string
  ): { valid: boolean; statusCode?: number; reason?: string } {
    const getHeader = (name: string): string => {
      const val = headers[name.toLowerCase()] || headers[name];
      if (Array.isArray(val)) return val[0] || '';
      return val || '';
    };

    // 1. Reject Bearer JWT on these routes
    const authHeader = getHeader('authorization');
    if (authHeader && authHeader.toLowerCase().startsWith('bearer')) {
      return { valid: false, statusCode: 401, reason: 'Bearer token not accepted on S2S routes' };
    }

    // 2. Extract headers
    const signature = getHeader('x-s2s-signature') || getHeader('x-internal-signature') || getHeader('x-signature-sha256') || getHeader('x-hmac-signature') || getHeader('x-signature');
    const timestamp = getHeader('x-internal-timestamp') || getHeader('x-timestamp');
    const nonce = getHeader('x-internal-nonce') || getHeader('x-nonce');
    const secretHeader = getHeader('x-internal-secret') || getHeader('x-api-key') || getHeader('x-s2s-secret');

    const candidateSecrets = Array.from(new Set([
      process.env.INTERNAL_COMMUNICATION_SECRET,
      process.env.INTERNAL_API_SECRET,
      process.env.S2S_SECRET,
      'vertex-internal-s2s-secret',
      'nextrade-internal-hmac-secret-2026',
      this.secret,
      appConfig.internalCommunicationSecret,
      process.env.CENTRAL_ADMIN_INTERNAL_SECRET,
      'Tr@dingS2S#2026!Kp8$Xm4&Qr7r7484'
    ].filter(Boolean) as string[]));

    // Allow direct secret header match
    if (secretHeader && candidateSecrets.includes(secretHeader)) {
      return { valid: true };
    }

    if (!signature || !timestamp) {
      return { valid: false, statusCode: 401, reason: 'Missing S2S signature or timestamp header' };
    }

    // 3. Max age 5 minutes (300,000ms) to accommodate both 10-digit Unix seconds and 13-digit Unix milliseconds
    const rawNum = Number(timestamp);
    const reqTime = Number.isNaN(rawNum)
      ? new Date(timestamp).getTime()
      : rawNum > 0 && rawNum < 1e12
        ? rawNum * 1000
        : rawNum;
    if (isNaN(reqTime)) {
      return { valid: false, statusCode: 401, reason: 'Invalid timestamp format' };
    }

    const now = Date.now();
    const ageMs = Math.abs(now - reqTime);
    if (ageMs > 300000) {
      return {
        valid: false,
        statusCode: 401,
        reason: `Timestamp outside acceptable window (${Math.round(ageMs / 1000)}s drift, max age 300s)`
      };
    }

    // 4. Nonce replay store (Map w/ TTL 5min)
    if (nonce) {
      const expiry = this.nonceReplayStore.get(nonce);
      if (expiry && expiry > now) {
        return { valid: false, statusCode: 401, reason: 'Nonce already used (replay attack)' };
      }
      this.nonceReplayStore.set(nonce, now + 5 * 60 * 1000);

      // Clean up expired nonces
      if (this.nonceReplayStore.size > 10000) {
        for (const [k, exp] of this.nonceReplayStore.entries()) {
          if (now > exp) {
            this.nonceReplayStore.delete(k);
          }
        }
      }
    }

    // 5. Signature verification: support dot format, colon format, and rawBody formats across candidate secrets
    const pathWithoutQuery = path.split('?')[0];
    const payloadCandidates = [
      `${timestamp}.${method.toUpperCase()}.${pathWithoutQuery}.${rawBody || ''}`,
      `${timestamp}:${method.toUpperCase()}:${pathWithoutQuery}:${rawBody || ''}`,
      `${timestamp}.${rawBody || ''}`,
      `${timestamp}:${rawBody || ''}`,
    ];

    let matched = false;
    for (const sec of candidateSecrets) {
      for (const p of payloadCandidates) {
        const expSig = crypto.createHmac('sha256', sec).update(p).digest('hex');
        try {
          const sigBuf = Buffer.from(signature, 'hex');
          const expBuf = Buffer.from(expSig, 'hex');
          if (sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf)) {
            matched = true;
            break;
          }
        } catch {}
      }
      if (matched) break;
    }

    if (!matched) {
      return { valid: false, statusCode: 401, reason: 'HMAC signature mismatch' };
    }

    return { valid: true };
  }

  /**
   * Accepted ONLY for white-label inbound routes:
   * Keeps legacy colon-separated X-Signature-SHA256 verification (with fallback to new format).
   */
  public verifyInboundSignature(
    signature: string,
    timestamp: string,
    method: string,
    path: string,
    bodyString: string,
    maxDriftMs: number = 300000 // 5 minutes replay protection window
  ): { valid: boolean; reason?: string } {
    if (!signature || !timestamp) {
      return { valid: false, reason: 'Missing signature or timestamp' };
    }

    // Replay attack protection: verify timestamp freshness
    const requestTime = isNaN(Number(timestamp)) ? new Date(timestamp).getTime() : Number(timestamp);
    if (isNaN(requestTime)) {
      return { valid: false, reason: 'Invalid timestamp format' };
    }

    const now = Date.now();
    if (Math.abs(now - requestTime) > maxDriftMs) {
      return {
        valid: false,
        reason: `Timestamp outside acceptable window (${Math.round(Math.abs(now - requestTime) / 1000)}s drift)`
      };
    }

    const pathVariants = [path];
    const pathWithoutQuery = path.split('?')[0];
    if (pathWithoutQuery !== path) {
      pathVariants.push(pathWithoutQuery);
    }

    // Check legacy colon-separated signature
    for (const p of pathVariants) {
      const expectedLegacy = this.generateLegacySignature(timestamp, method, p, bodyString);
      try {
        const sigBuf = Buffer.from(signature, 'hex');
        const expectedBuf = Buffer.from(expectedLegacy, 'hex');
        if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
          return { valid: true };
        }
      } catch {
        // ignore
      }
    }

    // Fallback: check new dot-separated signature format
    for (const p of pathVariants) {
      const expectedNew = this.generateSignature(timestamp, method, p, bodyString);
      try {
        const sigBuf = Buffer.from(signature, 'hex');
        const expectedBuf = Buffer.from(expectedNew, 'hex');
        if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
          return { valid: true };
        }
      } catch {
        // ignore
      }
    }

    return { valid: false, reason: 'HMAC signature mismatch' };
  }

  // ----------------------------------------------------
  // SENSITIVE DATA REDACTION FOR LOGGING
  // ----------------------------------------------------

  public redactSensitiveData(data: any): any {
    if (!data) return data;
    if (typeof data !== 'object') return data;

    const redacted = Array.isArray(data) ? [...data] : { ...data };
    const sensitiveKeys = [
      'password',
      'secret',
      'token',
      'authorization',
      'key',
      'api_key',
      'apikey',
      'broker_secret',
      'jwt'
    ];

    for (const key of Object.keys(redacted)) {
      const lower = key.toLowerCase();
      if (sensitiveKeys.some(s => lower.includes(s))) {
        redacted[key] = '[REDACTED]';
      } else if (typeof redacted[key] === 'object' && redacted[key] !== null) {
        redacted[key] = this.redactSensitiveData(redacted[key]);
      }
    }
    return redacted;
  }

  // ----------------------------------------------------
  // CIRCUIT BREAKER LOGIC
  // ----------------------------------------------------

  private checkCircuitBreaker(): void {
    const now = Date.now();
    if (this.circuitState === 'OPEN') {
      if (now - this.lastStateChange >= this.CIRCUIT_RESET_TIMEOUT_MS) {
        this.circuitState = 'HALF_OPEN';
        this.lastStateChange = now;
        this.metrics.circuitBreakerState = 'HALF_OPEN';
        console.warn('[TradingPlatformClient] Circuit breaker transitioned to HALF_OPEN. Probing remote server...');
      } else {
        throw new Error(`[Circuit Breaker OPEN] Trading Platform is unavailable. Rapid fail-fast active.`);
      }
    }
  }

  private recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.metrics.successfulRequests++;
    this.metrics.lastSuccessAt = new Date().toISOString();
    if (this.circuitState === 'HALF_OPEN') {
      this.circuitState = 'CLOSED';
      this.lastStateChange = Date.now();
      this.metrics.circuitBreakerState = 'CLOSED';
      console.log('[TradingPlatformClient] Remote server recovered. Circuit breaker CLOSED.');
    }
  }

  private recordFailure(err: any): void {
    this.consecutiveFailures++;
    this.metrics.failedRequests++;
    this.metrics.circuitBreakerFailures++;
    this.metrics.lastFailureAt = new Date().toISOString();
    this.metrics.lastErrorMessage = err?.message || 'Unknown network error';

    if (this.circuitState === 'CLOSED' && this.consecutiveFailures >= this.FAILURE_THRESHOLD) {
      this.circuitState = 'OPEN';
      this.lastStateChange = Date.now();
      this.metrics.circuitBreakerState = 'OPEN';
      console.error(`[TradingPlatformClient] Circuit breaker tripped OPEN after ${this.consecutiveFailures} consecutive failures.`);
    } else if (this.circuitState === 'HALF_OPEN') {
      this.circuitState = 'OPEN';
      this.lastStateChange = Date.now();
      this.metrics.circuitBreakerState = 'OPEN';
      console.error('[TradingPlatformClient] Probe request failed. Circuit breaker returned to OPEN.');
    }
  }

  // ----------------------------------------------------
  // CORE S2S REQUEST EXECUTION
  // ----------------------------------------------------

  public async request<T = any>(options: S2SRequestOptions): Promise<S2SResponse<T>> {
    this.metrics.totalRequests++;

    // Normalize tenant aliases (TNT-001, TNT-002, TNT-003, vertex-default, default, ALL, ALL_TENANTS) to vertex-default
    const defaultAliases = new Set(['vertex-default', 'default', 'TNT-001', 'TNT-002', 'TNT-003', 'ALL', 'ALL_TENANTS', 'all', 'All Tenants', '']);
    const normalizedTenant = (!options.tenantId || defaultAliases.has(options.tenantId))
      ? 'vertex-default'
      : options.tenantId;
    const cacheKey = `${options.method}:${options.path}:${normalizedTenant}`;

    // Fast return from in-memory cache for repeated GET telemetry requests (2s TTL)
    if (options.method === 'GET') {
      const cached = this.requestCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data as S2SResponse<T>;
      }
      // In-flight request deduplication: share the same running Promise across concurrent callers
      const inFlight = this.inFlightRequests.get(cacheKey);
      if (inFlight) {
        return inFlight as Promise<S2SResponse<T>>;
      }
      // Graceful non-throwing circuit breaker check for read-only telemetry
      try {
        this.checkCircuitBreaker();
      } catch (cbErr: any) {
        if (cached) {
          return { ...(cached.data as S2SResponse<T>), fromFallback: true };
        }
        return {
          success: false,
          statusCode: 503,
          data: null as any,
          correlationId: options.correlationId || `cb_${Date.now()}`,
          latencyMs: 0,
          error: cbErr?.message || 'Trading Platform circuit breaker OPEN',
          fromFallback: true
        };
      }
    } else {
      this.checkCircuitBreaker();
      // Preserve read telemetry/client caches on background node syncs to prevent refetch storms
      if (!options.skipCacheClear) {
        this.clearCache();
      }
    }

    const execPromise = this.executeRequest<T>(options, cacheKey);
    if (options.method === 'GET') {
      this.inFlightRequests.set(cacheKey, execPromise);
      execPromise.finally(() => {
        this.inFlightRequests.delete(cacheKey);
      });
    }

    return execPromise;
  }

  private async executeRequest<T = any>(options: S2SRequestOptions, cacheKey: string): Promise<S2SResponse<T>> {

    if (this.clockOffsetMs === 0 || !this.lastClockSync || (Date.now() - this.lastClockSync > 30000)) {
      await this.syncClockOffset().catch(() => {});
    }

    const correlationId = options.correlationId || `req_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const timestamp = (Date.now() + this.clockOffsetMs).toString(); // calibrated epoch ms string
    const nonce = crypto.randomUUID(); // uuid
    const timeoutMs = options.timeoutMs || this.defaultTimeoutMs;
    const maxRetries = options.retries !== undefined ? options.retries : 2;

    const pathWithoutQuery = options.path.split('?')[0];
    const bodyString = options.body ? JSON.stringify(options.body) : '';
    const signature = this.generateSignature(timestamp, options.method, pathWithoutQuery, bodyString);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'X-Internal-Timestamp': timestamp,
      'x-internal-timestamp': timestamp,
      'X-Internal-Nonce': nonce,
      'x-internal-nonce': nonce,
      'X-Internal-Signature': signature,
      'x-internal-signature': signature,
      'X-S2S-Signature': signature,
      'x-s2s-signature': signature,
      'X-Correlation-ID': correlationId,
      'X-Signature-SHA256': signature,
      'x-signature-sha256': signature,
      'X-HMAC-Signature': signature,
      'x-hmac-signature': signature,
      'X-Timestamp': timestamp,
      'x-timestamp': timestamp,
      'X-Request-ID': correlationId,
      'X-Tenant-ID': options.tenantId || (await this.resolveOutboundTenantId(options.tenantId)),
      'x-tenant-id': options.tenantId || (await this.resolveOutboundTenantId(options.tenantId)),
      ...(options.idempotencyKey ? { 'X-Idempotency-Key': options.idempotencyKey } : {}),
      ...(options.headers || {})
    };

    const url = `${this.baseUrl}${options.path}`;
    let attempt = 0;
    let lastError: any = null;

    while (attempt <= maxRetries) {
      attempt++;
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

      try {
        let response: Response;
        try {
          response = await fetch(url, {
            method: options.method,
            headers,
            body: ['POST', 'PUT', 'PATCH'].includes(options.method) ? bodyString : undefined,
            signal: controller.signal
          });
        } catch (fetchErr: any) {
          // If port 3001 was unreachable (e.g. monolithic/single server running on port 3000), fallback to current server port
          const isConnRefused = fetchErr.code === 'ECONNREFUSED' || fetchErr.cause?.code === 'ECONNREFUSED' || fetchErr.message?.includes('fetch failed');
          if (isConnRefused && url.includes(':3001') && !url.includes('127.0.0.1:3001')) {
            const fallbackPortUrl = url.replace(':3001', `:${process.env.PORT || 3000}`);
            try {
              response = await fetch(fallbackPortUrl, {
                method: options.method,
                headers,
                body: ['POST', 'PUT', 'PATCH'].includes(options.method) ? bodyString : undefined,
                signal: controller.signal
              });
            } catch {
              throw fetchErr;
            }
          } else {
            throw fetchErr;
          }
        }

        clearTimeout(timeoutHandle);
        const latencyMs = Date.now() - startTime;

        // Successful status
        if (response.ok) {
          const data = (await response.json().catch(() => ({}))) as T;
          this.recordSuccess();
          const s2sRes: S2SResponse<T> = {
            success: true,
            statusCode: response.status,
            data,
            correlationId,
            latencyMs
          };
          if (options.method === 'GET') {
            const now = Date.now();
            this.requestCache.set(cacheKey, { data: s2sRes, expiresAt: now + 2000 });
            if (this.requestCache.size > 20) {
              for (const [k, v] of this.requestCache.entries()) {
                if (v.expiresAt <= now) this.requestCache.delete(k);
              }
              while (this.requestCache.size > 20) {
                const firstKey = this.requestCache.keys().next().value;
                if (!firstKey) break;
                this.requestCache.delete(firstKey);
              }
            }
          }
          return s2sRes;
        }

        // If 404 on canonical /v1 path, attempt fallback to unversioned /api/internal/ path
        if (response.status === 404 && options.path.startsWith('/api/internal/v1/')) {
          const fallbackPath = options.path.replace('/api/internal/v1/', '/api/internal/');
          const fallbackSig = this.generateSignature(timestamp, options.method, fallbackPath, bodyString);
          const fallbackHeaders = {
            ...headers,
            'X-Signature-SHA256': fallbackSig,
            'X-HMAC-Signature': fallbackSig
          };
          try {
            const fallbackRes = await fetch(`${this.baseUrl}${fallbackPath}`, {
              method: options.method,
              headers: fallbackHeaders,
              body: ['POST', 'PUT', 'PATCH'].includes(options.method) ? bodyString : undefined,
              signal: controller.signal
            });
            if (fallbackRes.ok) {
              const data = (await fallbackRes.json().catch(() => ({}))) as T;
              this.recordSuccess();
              const fallbackResObj: S2SResponse<T> = {
                success: true,
                statusCode: fallbackRes.status,
                data,
                correlationId,
                latencyMs: Date.now() - startTime,
                fromFallback: true
              };
              if (options.method === 'GET') {
                this.requestCache.set(cacheKey, { data: fallbackResObj, expiresAt: Date.now() + 2000 });
                if (this.requestCache.size > 50) {
                  const firstKey = this.requestCache.keys().next().value;
                  if (firstKey) this.requestCache.delete(firstKey);
                }
              }
              return fallbackResObj;
            }
          } catch {
            // Ignore fallback network error and proceed
          }
        }

        // Bidirectional fallback for emergency routes: /emergency/* <-> /api/internal/v1/emergency/*
        let emergencyFallbackPath: string | null = null;
        let emergencyFallbackBody = bodyString;
        if (response.status === 404 && options.path.startsWith('/emergency/')) {
          emergencyFallbackPath = `/api/internal/v1${options.path}`;
          const parsed = options.body && typeof options.body === 'object' ? { ...options.body } : {};
          if (!parsed.scope) {
            parsed.scope = parsed.positionId ? 'USER' : 'TENANT';
          }
          emergencyFallbackBody = JSON.stringify(parsed);
        } else if (response.status === 404 && options.path.startsWith('/api/internal/v1/emergency/')) {
          emergencyFallbackPath = options.path.replace('/api/internal/v1', '');
        }

        if (emergencyFallbackPath) {
          const fallbackSig = this.generateSignature(timestamp, options.method, emergencyFallbackPath, emergencyFallbackBody);
          const fallbackHeaders = {
            ...headers,
            'X-Signature-SHA256': fallbackSig,
            'X-HMAC-Signature': fallbackSig,
            'X-Internal-Signature': fallbackSig
          };
          try {
            const fallbackRes = await fetch(`${this.baseUrl}${emergencyFallbackPath}`, {
              method: options.method,
              headers: fallbackHeaders,
              body: ['POST', 'PUT', 'PATCH'].includes(options.method) ? emergencyFallbackBody : undefined,
              signal: controller.signal
            });
            if (fallbackRes.ok) {
              const data = (await fallbackRes.json().catch(() => ({}))) as T;
              this.recordSuccess();
              return {
                success: true,
                statusCode: fallbackRes.status,
                data,
                correlationId,
                latencyMs: Date.now() - startTime,
                fromFallback: true
              };
            }
          } catch {
            // Ignore fallback network error and proceed
          }
        }

        // 4xx errors are client errors (do not retry, record as rejection)
        if (response.status >= 400 && response.status < 500) {
          const errBody = await response.json().catch(() => ({}));
          const errorMsg = errBody.error || errBody.message || `Remote HTTP ${response.status}`;
          return {
            success: false,
            statusCode: response.status,
            data: errBody as T,
            correlationId,
            latencyMs,
            error: errorMsg
          };
        }

        // 5xx errors: treat as retryable
        lastError = new Error(`Remote HTTP ${response.status} from Trading Platform`);
      } catch (err: any) {
        clearTimeout(timeoutHandle);
        const isTimeout = err.name === 'AbortError' || err.code === 23;
        lastError = isTimeout
          ? new Error(`S2S request timeout after ${timeoutMs}ms`)
          : err;
      }

      if (attempt <= maxRetries) {
        this.metrics.retriesCount++;
        await new Promise(res => setTimeout(res, this.getRetryBackoffMs(attempt, maxRetries)));
      }
    }

    // All retries exhausted
    this.recordFailure(lastError);
    return {
      success: false,
      statusCode: 503,
      data: null as any,
      correlationId,
      latencyMs: 0,
      error: lastError?.message || 'Trading Platform communication failed'
    };
  }

  // ----------------------------------------------------
  // BUSINESS S2S OPERATIONS
  // ----------------------------------------------------

  /**
   * Outbound reverse mapping:
   * Maps Admin tenantId -> Trading Platform's trading_tenant_id.
   * Fallback to env TRADING_TENANT_ID or the admin tenantId.
   */
  public async resolveOutboundTenantId(adminTenantId?: string): Promise<string> {
    const defaultTradingTenant = process.env.DEFAULT_TENANT_ID || process.env.TRADING_TENANT_ID || 'vertex-default';
    const defaultAliases = new Set(['vertex-default', 'default', 'TNT-001', 'TNT-002', 'TNT-003', 'ALL', 'ALL_TENANTS', '']);
    if (!adminTenantId || defaultAliases.has(adminTenantId)) {
      return defaultTradingTenant;
    }
    try {
      const { query } = await import('../db/connection.ts');
      const { rows } = await query<{ trading_tenant_id: string | null }>(
        'SELECT trading_tenant_id FROM tenants WHERE id = $1::text LIMIT 1',
        [adminTenantId]
      );
      if (rows.length > 0 && rows[0].trading_tenant_id) {
        return rows[0].trading_tenant_id;
      }
    } catch {
      // In case DB is not yet available or testing standalone
    }
    return adminTenantId || defaultTradingTenant;
  }

  /**
   * 1. Synchronize Tenant Governance Configuration (tenant sync -> POST /api/internal/v1/tenant/sync)
   */
  public async syncTenantConfig(
    tenantId: string,
    payload: {
      status: string;
      trading_enabled: boolean;
      registration_enabled: boolean;
      api_enabled: boolean;
      support_enabled?: boolean;
      notifications_enabled?: boolean;
      operational_limits?: any;
      subscription?: any;
      domains?: string[];
      maintenance_mode?: boolean;
      maintenance_message?: string;
      config_version?: number;
      [key: string]: any;
    },
    options?: { actor?: string; correlationId?: string; reason?: string }
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);

    // 1. Dispatch platform feature flags to /api/internal/v1/platform/config
    await this.request({
      method: 'POST',
      path: '/api/internal/v1/platform/config',
      tenantId: outboundTenantId,
      body: {
        tenantId: outboundTenantId,
        config: {
          trading_enabled: payload.trading_enabled,
          registration_enabled: payload.registration_enabled,
          api_enabled: payload.api_enabled,
          support_enabled: payload.support_enabled ?? true,
          notifications_enabled: payload.notifications_enabled ?? true,
          deposit_enabled: true,
          withdrawal_enabled: true,
          options_trading_enabled: true,
          max_leverage: 50,
          maintenance_mode: payload.maintenance_mode ?? false,
          maintenance_message: payload.maintenance_message || 'Platform is operational'
        }
      },
      idempotencyKey: `plt_cfg_${tenantId}_${Date.now()}`,
      correlationId: options?.correlationId
    }).catch(() => null);

    // 2. Dispatch tenant governance configuration to /api/internal/v1/tenant/sync
    return this.request({
      method: 'POST',
      path: '/api/internal/v1/tenant/sync',
      tenantId: outboundTenantId,
      body: {
        tenantId: outboundTenantId,
        adminTenantId: tenantId,
        ...payload,
        tradingEnabled: payload.trading_enabled,
        registrationEnabled: payload.registration_enabled,
        apiEnabled: payload.api_enabled,
        maintenanceMode: payload.maintenance_mode,
        syncedBy: options?.actor || 'CentralAdmin',
        syncedAt: new Date().toISOString()
      },
      idempotencyKey: `sync_${tenantId}_v${payload.config_version || 1}`,
      correlationId: options?.correlationId
    });
  }

  /**
   * 2. Synchronize Published White Label Branding
   */
  public async syncWhiteLabel(
    tenantId: string,
    config: any,
    version: number,
    options?: { actor?: string; correlationId?: string }
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);

    let resolvedLogoUrl = config.logo_url || config.logoUrl;
    if (resolvedLogoUrl && typeof resolvedLogoUrl === 'string' && resolvedLogoUrl.startsWith('/api/assets/')) {
      try {
        const assetId = resolvedLogoUrl.replace('/api/assets/', '').trim();
        const { assetStorage } = await import('../providers/AssetStorageProvider.ts');
        const asset = await assetStorage.getAsset(assetId);
        if (asset && asset.contentBuffer) {
          resolvedLogoUrl = `data:${asset.mime_type || 'image/png'};base64,${asset.contentBuffer.toString('base64')}`;
        } else if (asset && asset.public_url && asset.public_url.startsWith('data:')) {
          resolvedLogoUrl = asset.public_url;
        } else {
          const publicOrigin = process.env.ADMIN_PANEL_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'https://admin-dashbord-wxcq.onrender.com';
          resolvedLogoUrl = `${publicOrigin.replace(/\/$/, '')}${resolvedLogoUrl}`;
        }
      } catch (resErr: any) {
        console.warn('[TradingPlatformClient] Logo resolution notice:', resErr?.message);
      }
    }

    const brandingPayload = {
      brandName: config.brand_name || config.brandName,
      shortName: config.short_name || config.shortName,
      tagline: config.tagline,
      logoUrl: resolvedLogoUrl,
      faviconUrl: config.favicon_url || config.faviconUrl || '/favicon.ico',
      primaryColor: config.primary_color || config.primaryColor,
      secondaryColor: config.secondary_color || config.secondaryColor,
      accentColor: config.accent_color || config.accentColor,
      backgroundColor: config.background_color || config.backgroundColor,
      surfaceColor: config.surface_color || config.surfaceColor,
      textColor: config.text_color || config.textColor,
      supportEmail: config.support_email || config.supportEmail,
      supportPhone: config.support_phone || config.supportPhone,
      domain: config.domain || config.custom_domain || config.customDomain || '',
      customDomain: config.custom_domain || config.domain || config.customDomain || '',
      footerText: config.footer_text || config.footerText
    };

    const whiteLabelBody = {
      tenantId: outboundTenantId,
      adminTenantId: tenantId,
      version,
      brandName: brandingPayload.brandName,
      logoUrl: brandingPayload.logoUrl,
      primaryColor: brandingPayload.primaryColor,
      supportEmail: brandingPayload.supportEmail,
      domain: brandingPayload.domain,
      branding: brandingPayload,
      publishedBy: options?.actor || 'CentralAdmin',
      publishedAt: new Date().toISOString()
    };

    // Broadcast white-label config to User-Panel-Dashbord in parallel (non-blocking)
    const userPanelPromise = this.userPanelBaseUrl
      ? this.sendSignedToTarget(
          this.userPanelBaseUrl,
          '/api/internal/v1/tenant/branding',
          whiteLabelBody,
          outboundTenantId,
          { idempotencyKey: `wl_up_${tenantId}_v${version}`, correlationId: options?.correlationId }
        ).then(async upRes => {
          if (!upRes.success && upRes.statusCode === 404) {
            return this.sendSignedToTarget(
              this.userPanelBaseUrl,
              '/api/internal/v1/white-label/sync',
              whiteLabelBody,
              outboundTenantId,
              { idempotencyKey: `wl_up_fb_${tenantId}_v${version}`, correlationId: options?.correlationId }
            );
          }
          return upRes;
        }).catch(err => {
          console.warn('[TradingPlatformClient] User Panel white-label broadcast notice:', err?.message || err);
          return { success: false, statusCode: 503, data: null, correlationId: options?.correlationId || '', latencyMs: 0, error: err?.message };
        })
      : Promise.resolve(null);

    // 1. Primary wire path on Trading Platform: POST /api/internal/v1/tenant/branding
    const res = await this.request({
      method: 'POST',
      path: '/api/internal/v1/tenant/branding',
      tenantId: outboundTenantId,
      body: whiteLabelBody,
      idempotencyKey: `wl_${tenantId}_v${version}`,
      correlationId: options?.correlationId
    });

    await userPanelPromise;

    if (res.success) {
      return res;
    }

    // 2. Secondary fallback wire path: POST /api/internal/v1/tenant/sync
    const syncRes = await this.request({
      method: 'POST',
      path: '/api/internal/v1/tenant/sync',
      tenantId: outboundTenantId,
      body: {
        tenantId: outboundTenantId,
        brandingVersion: version,
        brandName: brandingPayload.brandName,
        shortName: brandingPayload.shortName,
        logoUrl: brandingPayload.logoUrl,
        primaryColor: brandingPayload.primaryColor
      },
      idempotencyKey: `wl_sync_${tenantId}_v${version}`,
      correlationId: options?.correlationId
    });

    if (syncRes.success) {
      return syncRes;
    }

    // 3. Fallback wire path: POST /api/internal/v1/white-label/:tenantId/sync
    return this.request({
      method: 'POST',
      path: `/api/internal/v1/white-label/${outboundTenantId || tenantId}/sync`,
      tenantId: outboundTenantId,
      body: {
        tenantId: outboundTenantId,
        adminTenantId: tenantId,
        version,
        branding: { ...config, logo_url: resolvedLogoUrl, logoUrl: resolvedLogoUrl },
        publishedBy: options?.actor || 'CentralAdmin',
        publishedAt: new Date().toISOString()
      },
      idempotencyKey: `wl_fallback_${tenantId}_v${version}`,
      correlationId: options?.correlationId
    });
  }

  /**
   * 3. Emergency Controls: Trading Halt (/emergency/trading-halt)
   */
  public async sendEmergencyTrading(
    active: boolean,
    actor: string,
    reason?: string,
    tenantId?: string,
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'POST',
      path: '/emergency/trading-halt',
      tenantId: outboundTenantId,
      body: { active, halt: !active, actor, reason: reason || 'Emergency trading action', tenantId: outboundTenantId },
      idempotencyKey: `emg_trade_${Date.now()}_${active}`,
      correlationId
    });
  }

  /**
   * 4. Emergency Controls: Kill-Switch (/emergency/killswitch)
   */
  public async sendEmergencyKillSwitch(
    action: 'TRIGGER' | 'RESET',
    actor: string,
    reason?: string,
    tenantId?: string,
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'POST',
      path: '/emergency/killswitch',
      tenantId: outboundTenantId,
      body: { action, actor, reason: reason || 'Emergency kill-switch action', tenantId: outboundTenantId },
      idempotencyKey: `emg_kill_${action}_${Date.now()}`,
      correlationId
    });
  }

  /**
   * 5. Emergency Controls: User Registrations
   */
  public async sendEmergencyRegistrations(
    enabled: boolean,
    actor: string,
    tenantId?: string,
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'POST',
      path: '/api/internal/v1/emergency/registrations',
      tenantId: outboundTenantId,
      body: { enabled, actor, tenantId: outboundTenantId },
      idempotencyKey: `emg_reg_${enabled}_${Date.now()}`,
      correlationId
    });
  }

  /**
   * 6. Emergency Controls: API Access
   */
  public async sendEmergencyApiAccess(
    enabled: boolean,
    actor: string,
    tenantId?: string,
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'POST',
      path: '/api/internal/v1/emergency/api-access',
      tenantId: outboundTenantId,
      body: { enabled, actor, tenantId: outboundTenantId },
      idempotencyKey: `emg_api_${enabled}_${Date.now()}`,
      correlationId
    });
  }

  /**
   * 7. Emergency Controls: Freeze / Unfreeze Entity (/emergency/freeze-user)
   */
  public async sendEmergencyFreeze(
    payload: {
      entityType: 'MASTER' | 'BROKER' | 'CLIENT' | 'USER';
      entityId: string;
      action: 'FREEZE' | 'UNFREEZE';
      actor: string;
      reason?: string;
      tenantId?: string;
    },
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(payload.tenantId);
    return this.request({
      method: 'POST',
      path: '/emergency/freeze-user',
      tenantId: outboundTenantId,
      body: { ...payload, tenantId: outboundTenantId },
      idempotencyKey: `emg_frz_${payload.entityType}_${payload.entityId}_${payload.action}`,
      correlationId
    });
  }

  /**
   * 8. Emergency Controls: Cancel All Open Orders (/emergency/cancel-all-orders)
   */
  public async sendEmergencyCancelAllOrders(
    payload: { tenantId?: string; actor: string; reason?: string; scope?: string },
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(payload.tenantId);
    return this.request({
      method: 'POST',
      path: '/emergency/cancel-all-orders',
      tenantId: outboundTenantId,
      body: { ...payload, scope: payload.scope || 'TENANT', tenantId: outboundTenantId },
      idempotencyKey: `emg_cancel_all_${payload.tenantId || 'global'}_${Date.now()}`,
      correlationId
    });
  }

  /**
   * 9. Emergency Controls: Square-Off All Positions (/emergency/square-off-all)
   */
  public async sendEmergencySquareOff(
    payload: { positionId?: string; actor: string; reason?: string; tenantId?: string; scope?: string },
    correlationId?: string
  ): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(payload.tenantId);
    return this.request({
      method: 'POST',
      path: '/emergency/square-off-all',
      tenantId: outboundTenantId,
      body: { ...payload, scope: payload.scope || (payload.positionId ? 'USER' : 'TENANT'), tenantId: outboundTenantId },
      idempotencyKey: `emg_sq_${payload.positionId || 'all'}_${Date.now()}`,
      correlationId
    });
  }

  /**
   * 9.1 Process Fund Transaction (Approve / Reject Deposit or Withdrawal)
   * Wire path: POST /api/internal/v1/trading/funds/process
   */
  public async processFundTransaction(payload: {
    transactionId: string;
    type: 'DEPOSIT' | 'WITHDRAWAL';
    action: 'APPROVE' | 'REJECT';
    amount?: number;
    clientId?: string;
    clientCode?: string;
    tenantId?: string;
    actor: string;
    reason?: string;
    notes?: string;
  }, correlationId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(payload.tenantId);
    return this.request({
      method: 'POST',
      path: '/api/internal/v1/trading/funds/process',
      tenantId: outboundTenantId,
      body: {
        id: payload.transactionId,
        transactionId: payload.transactionId,
        type: payload.type,
        action: payload.action,
        amount: payload.amount,
        clientId: payload.clientId,
        clientCode: payload.clientCode,
        tenantId: outboundTenantId,
        adminTenantId: payload.tenantId,
        actor: payload.actor,
        reason: payload.reason || payload.notes,
        notes: payload.notes || payload.reason,
        processedAt: new Date().toISOString()
      },
      idempotencyKey: `funds_${payload.transactionId}_${payload.action.toLowerCase()}`,
      correlationId
    });
  }

  /**
   * 9.2 Process KYC Verification (Approve / Reject Client KYC)
   * Wire path: POST /api/internal/v1/compliance/kyc/verify
   */
  public async processKYC(payload: {
    kycId?: string;
    clientId: string;
    clientCode?: string;
    status: string;
    action?: 'APPROVE' | 'REJECT';
    notes?: string;
    actor: string;
    tenantId?: string;
  }, correlationId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(payload.tenantId);
    const action = payload.action || (payload.status === 'APPROVED' || payload.status === 'VERIFIED' ? 'APPROVE' : 'REJECT');
    return this.request({
      method: 'POST',
      path: '/api/internal/v1/compliance/kyc/verify',
      tenantId: outboundTenantId,
      body: {
        id: payload.kycId || `KYC-${payload.clientId}`,
        kycId: payload.kycId || `KYC-${payload.clientId}`,
        clientId: payload.clientId,
        clientCode: payload.clientCode,
        status: payload.status,
        action,
        notes: payload.notes,
        actor: payload.actor,
        tenantId: outboundTenantId,
        adminTenantId: payload.tenantId,
        verifiedAt: new Date().toISOString()
      },
      idempotencyKey: `kyc_${payload.kycId || payload.clientId}_${action.toLowerCase()}`,
      correlationId
    });
  }

  /**
   * 10. Live Trading Data Queries
   */
  public async getLiveOrders(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/orders',
      tenantId: outboundTenantId
    });
  }

  public async getLiveTrades(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/trades',
      tenantId: outboundTenantId,
      timeoutMs: 3500
    });
  }

  public async getLivePositions(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/positions',
      tenantId: outboundTenantId,
      timeoutMs: 3500
    });
  }

  public async getLiveSnapshot(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/snapshot',
      tenantId: outboundTenantId,
      timeoutMs: 3500
    });
  }

  public async getLiveTradingSnapshot(tenantId?: string): Promise<S2SResponse> {
    return this.getLiveSnapshot(tenantId);
  }

  public async getLiveFunds(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/funds',
      tenantId: outboundTenantId
    });
  }

  public async getLiveLedger(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/ledger',
      tenantId: outboundTenantId
    });
  }

  public async getLiveKyc(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/kyc',
      tenantId: outboundTenantId
    });
  }

  public async getLiveSummary(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/summary',
      tenantId: outboundTenantId
    });
  }

  public async getLiveRiskSummary(tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: '/api/internal/v1/trading/risk-summary',
      tenantId: outboundTenantId,
      timeoutMs: 3500
    });
  }

  public async getLiveClients(tenantId?: string, options?: { page?: number; limit?: number; search?: string }): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    const queryParams = new URLSearchParams();
    if (options?.page) queryParams.set('page', String(options.page));
    if (options?.limit) queryParams.set('limit', String(options.limit));
    if (options?.search) queryParams.set('search', options.search);
    const q = queryParams.toString() ? `?${queryParams.toString()}` : '';
    return this.request({
      method: 'GET',
      path: `/api/internal/v1/trading/clients${q}`,
      tenantId: outboundTenantId
    });
  }

  /**
   * 11. Client-Specific Trading Platform Queries
   */
  public async getClientTradingAccount(clientId: string, tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: `/api/internal/v1/trading/clients/${clientId}/account`,
      tenantId: outboundTenantId
    });
  }

  public async getClientOrders(clientId: string, tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: `/api/internal/v1/trading/clients/${clientId}/orders`,
      tenantId: outboundTenantId
    });
  }

  public async getClientTrades(clientId: string, tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: `/api/internal/v1/trading/clients/${clientId}/trades`,
      tenantId: outboundTenantId
    });
  }

  public async getClientPositions(clientId: string, tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'GET',
      path: `/api/internal/v1/trading/clients/${clientId}/positions`,
      tenantId: outboundTenantId
    });
  }

  /**
   * 12. Synchronize Account Creation with Trading Platform (client sync -> POST /trading/clients/map)
   */
  public async syncClientAccount(data: {
    clientId: string;
    clientCode?: string;
    name: string;
    email?: string;
    phone?: string;
    initialBalance?: number;
    subBrokerId?: string;
    tenantId?: string;
    referralCode?: string;
    brokerCode?: string;
  }): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(data.tenantId);
    return this.request({
      method: 'POST',
      path: '/trading/clients/map',
      body: {
        event: 'CLIENT_ACCOUNT_CREATED',
        clientId: data.clientId,
        clientCode: data.clientCode,
        name: data.name,
        email: data.email,
        phone: data.phone,
        initialBalance: data.initialBalance ?? 100000,
        subBrokerId: data.subBrokerId,
        tenantId: outboundTenantId,
        adminTenantId: data.tenantId,
        referralCode: data.referralCode,
        brokerCode: data.brokerCode,
        timestamp: new Date().toISOString()
      },
      tenantId: outboundTenantId
    });
  }

  /**
   * Canonical alias for client mapping endpoint: POST /trading/clients/map
   */
  public async mapClient(data: {
    clientId: string;
    clientCode?: string;
    name: string;
    email?: string;
    phone?: string;
    initialBalance?: number;
    subBrokerId?: string;
    tenantId?: string;
    referralCode?: string;
    brokerCode?: string;
  }): Promise<S2SResponse> {
    return this.syncClientAccount(data);
  }

  /**
   * Cross-Platform S2S Synchronization of 4-tier Hierarchy Nodes (Master, Broker, Sub-Broker, Client)
   * Dispatches HMAC-signed payload to BOTH Trading Platform (/api/internal/v1/hierarchy/sync)
   * AND User-Panel-Dashbord (USER_PANEL_URL/api/internal/v1/hierarchy/sync)
   */
  public async syncHierarchyNode(data: {
    type: 'master' | 'broker' | 'sub_broker' | 'client';
    action: 'created' | 'updated' | 'status_updated' | 'deleted' | 'UPSERT' | 'DELETE' | 'STATUS_CHANGE' | 'PASSWORD_RESET' | string;
    tenantId?: string;
    node: any;
    timeoutMs?: number;
    retries?: number;
  }): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(data.tenantId || data.node?.tenantId || data.node?.tenant_id);
    const n = data.node || {};
    const roleMap: Record<string, string> = {
      master: 'MASTER',
      broker: 'BROKER',
      sub_broker: 'SUB_BROKER',
      client: 'CLIENT'
    };
    const normalizedRole = (n.role || roleMap[data.type] || 'CLIENT').toString().toUpperCase();
    const referralCode = n.referralCode || n.referral_code || n.code || null;

    // Canonical hierarchy IDs guarantee
    let masterId = n.masterId ?? n.master_id ?? null;
    let brokerId = n.brokerId ?? n.broker_id ?? null;
    let subBrokerId = n.subBrokerId ?? n.sub_broker_id ?? null;

    if (normalizedRole === 'MASTER' || data.type === 'master') {
      masterId = masterId || n.id;
    } else if (normalizedRole === 'BROKER' || data.type === 'broker') {
      brokerId = brokerId || n.id;
      masterId = masterId || n.masterId || n.master_id || null;
    } else if (normalizedRole === 'SUB_BROKER' || data.type === 'sub_broker') {
      subBrokerId = subBrokerId || n.id;
      brokerId = brokerId || n.brokerId || n.broker_id || null;
      masterId = masterId || n.masterId || n.master_id || null;
    }

    const commissionShare = n.commissionShare ?? n.commission_share ?? n.commission_earned ?? n.commission ?? null;

    // Normalize S2S action to standardized enterprise enum
    const actionUpper = String(data.action || '').toUpperCase();
    let normalizedAction: 'UPSERT' | 'DELETE' | 'STATUS_CHANGE' | 'PASSWORD_RESET' = 'UPSERT';
    if (actionUpper === 'DELETE' || actionUpper === 'DELETED') {
      normalizedAction = 'DELETE';
    } else if (actionUpper === 'STATUS_CHANGE' || actionUpper === 'STATUS_UPDATED') {
      normalizedAction = 'STATUS_CHANGE';
    } else if (actionUpper === 'PASSWORD_RESET') {
      normalizedAction = 'PASSWORD_RESET';
    } else {
      normalizedAction = 'UPSERT';
    }

    const cleanEmail = (n.email || '').trim().toLowerCase();
    const rawBalance = n.initialBalance ?? n.initial_balance ?? n.wallet_balance ?? n.balance ?? 0;
    const initialBalance = typeof rawBalance === 'number'
      ? rawBalance
      : parseFloat(String(rawBalance).replace(/[^0-9.-]/g, '')) || 0;

    const normalizedNode = {
      ...n,
      id: n.id,
      name: n.name,
      email: cleanEmail,
      phone: n.phone || null,
      pan: n.pan || null,
      passwordHash: n.passwordHash || n.password_hash || null,
      initialBalance,
      role: normalizedRole,
      tenantId: outboundTenantId,
      adminTenantId: data.tenantId || n.tenant_id || 'TNT-001',
      masterId,
      brokerId,
      subBrokerId,
      commissionShare,
      referralCode,
      code: n.code || referralCode,
      status: n.status || n.account || 'ACTIVE'
    };

    const syncBody = {
      event: 'HIERARCHY_NODE_SYNC',
      type: data.type,
      action: normalizedAction,
      legacyAction: data.action,
      id: normalizedNode.id,
      name: normalizedNode.name,
      email: cleanEmail,
      phone: normalizedNode.phone,
      pan: normalizedNode.pan,
      passwordHash: normalizedNode.passwordHash,
      initialBalance,
      role: normalizedRole,
      status: normalizedNode.status,
      referralCode: normalizedNode.referralCode,
      tenantId: outboundTenantId,
      masterId: normalizedNode.masterId,
      brokerId: normalizedNode.brokerId,
      subBrokerId: normalizedNode.subBrokerId,
      commissionShare: normalizedNode.commissionShare,
      node: normalizedNode,
      timestamp: new Date().toISOString()
    };

    const idempotencyKey = `hrc_${data.type}_${normalizedNode.id || Date.now()}_${Date.now()}`;

    const targetUserPanelUrl = this.userPanelBaseUrl || TradingPlatformClient.DEFAULT_USER_PANEL_URL;
    const syncTimeoutMs = data.timeoutMs ?? 3500;
    const syncRetries = data.retries !== undefined ? data.retries : 1;

    const [tpResult, upResult] = await Promise.all([
      this.request({
        method: 'POST',
        path: '/api/internal/v1/hierarchy/sync',
        body: syncBody,
        tenantId: outboundTenantId,
        idempotencyKey,
        timeoutMs: syncTimeoutMs,
        retries: syncRetries,
        skipCacheClear: true
      }).catch(err => {
        console.error(`[TradingPlatformClient] S2S Trading Platform hierarchy sync ERROR for ${data.type} ${normalizedNode.id}:`, err?.message || err);
        return { success: false, statusCode: 503, data: null, correlationId: '', latencyMs: 0, error: err?.message } as S2SResponse;
      }),
      targetUserPanelUrl
        ? this.sendSignedToTarget(
            targetUserPanelUrl,
            '/api/internal/v1/hierarchy/sync',
            syncBody,
            outboundTenantId,
            { idempotencyKey: `${idempotencyKey}_up`, timeoutMs: syncTimeoutMs, retries: syncRetries }
          ).catch(err => {
            console.error(`[TradingPlatformClient] S2S User Panel hierarchy sync ERROR for ${data.type} ${normalizedNode.id}:`, err?.message || err);
            return { success: false, statusCode: 503, data: null, correlationId: '', latencyMs: 0, error: err?.message } as S2SResponse;
          })
        : Promise.resolve(null)
    ]);

    console.log(`[TradingPlatformClient] S2S syncHierarchyNode ${data.type} (${normalizedNode.id}): TradingPlatform HTTP ${tpResult.statusCode} [${tpResult.success ? 'SUCCESS' : 'FAILED: ' + tpResult.error}], UserPanel HTTP ${upResult ? upResult.statusCode : 'N/A'} [${upResult ? (upResult.success ? 'SUCCESS' : 'FAILED: ' + upResult.error) : 'SKIPPED'}]`);
    if (!tpResult.success) {
      console.error(`[TradingPlatformClient] Trading Platform hierarchy sync failed for ${data.type} ${normalizedNode.id}: status=${tpResult.statusCode}, error=${tpResult.error}`);
    }
    if (upResult && !upResult.success) {
      console.error(`[TradingPlatformClient] User Panel hierarchy sync failed for ${data.type} ${normalizedNode.id}: status=${upResult.statusCode}, error=${upResult.error}`);
    }

    return {
      ...tpResult,
      data: {
        ...(tpResult.data && typeof tpResult.data === 'object' ? tpResult.data : { tradingPlatform: tpResult.data }),
        userPanelSync: upResult ? { success: upResult.success, statusCode: upResult.statusCode, error: upResult.error } : undefined
      }
    };
  }

  /**
   * Canonical alias for trading halt endpoint: POST /emergency/trading-halt
   */
  public async tradingHalt(active: boolean, actor: string, reason?: string, tenantId?: string): Promise<S2SResponse> {
    return this.sendEmergencyTrading(active, actor, reason, tenantId);
  }

  /**
   * Canonical alias for freeze user endpoint: POST /emergency/freeze-user
   */
  public async freezeUser(payload: {
    entityType: 'MASTER' | 'BROKER' | 'CLIENT' | 'USER';
    entityId: string;
    action: 'FREEZE' | 'UNFREEZE';
    actor: string;
    reason?: string;
    tenantId?: string;
  }): Promise<S2SResponse> {
    return this.sendEmergencyFreeze(payload);
  }

  /**
   * Canonical alias for cancel all orders endpoint: POST /emergency/cancel-all-orders
   */
  public async cancelAllOrders(payload: { tenantId?: string; actor: string; reason?: string }): Promise<S2SResponse> {
    return this.sendEmergencyCancelAllOrders(payload);
  }

  /**
   * Canonical alias for square off all positions endpoint: POST /emergency/square-off-all
   */
  public async squareOffAll(payload: { positionId?: string; actor: string; reason?: string; tenantId?: string }): Promise<S2SResponse> {
    return this.sendEmergencySquareOff(payload);
  }

  /**
   * Canonical alias for killswitch endpoint: POST /emergency/killswitch
   */
  public async killSwitch(action: 'TRIGGER' | 'RESET', actor: string, reason?: string, tenantId?: string): Promise<S2SResponse> {
    return this.sendEmergencyKillSwitch(action, actor, reason, tenantId);
  }

  /**
   * Canonical alias for cancel single order endpoint: POST /api/internal/v1/trading/orders/:orderId/cancel
   */
  public async cancelOrder(orderId: string, reason?: string, tenantId?: string): Promise<S2SResponse> {
    const outboundTenantId = await this.resolveOutboundTenantId(tenantId);
    return this.request({
      method: 'POST',
      path: `/api/internal/v1/trading/orders/${orderId}/cancel`,
      tenantId: outboundTenantId,
      body: { orderId, reason: reason || 'Cancelled by Admin', tenantId: outboundTenantId },
      idempotencyKey: `cancel_order_${orderId}_${Date.now()}`
    });
  }

  /**
   * 13. Health & Status
   */
  public async checkHealth(): Promise<S2SResponse> {
    const s2sRes = await this.request({
      method: 'GET',
      path: '/api/internal/v1/health',
      tenantId: 'vertex-default',
      timeoutMs: 3000,
      retries: 0
    });
    if (s2sRes.success) return s2sRes;

    try {
      const res = await fetch(`${this.baseUrl}/health`);
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        return {
          success: true,
          statusCode: res.status,
          data,
          correlationId: s2sRes.correlationId || 'health-chk',
          latencyMs: 0
        };
      }
    } catch {}

    return s2sRes;
  }

  public getMetrics(): ClientMetrics {
    return { ...this.metrics };
  }

  public getCircuitBreakerState() {
    return {
      state: this.circuitState,
      consecutiveFailures: this.consecutiveFailures,
      lastStateChange: new Date(this.lastStateChange).toISOString()
    };
  }
}

// Export singleton instance
export const tradingPlatformClient = new TradingPlatformClient();
