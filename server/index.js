import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CONFIG, DIST_DIR, STORAGE_DIR } from './config.js';
import {
  DEFAULT_SETTINGS,
  db,
  formatDetectionRow,
  formatSpeciesRow,
  getSettingsMap,
  initDatabase,
  safeParseJson,
  seedDetectionsAndSettings,
  setSettingValue,
} from './db.js';
import {
  createSessionToken,
  decryptBuffer,
  encryptBuffer,
  generateApiKey,
  hashPassword,
  hashToken,
  makeInitials,
  verifyPassword,
  verifySessionSignature,
} from './security.js';
import { analyzeAudioSample } from './audioAnalyzer.js';
import {
  SAMPLES_DIR,
  ensureApprovedSampleFiles,
  toReviewerSampleDto,
} from './sampleGenerator.js';
import {
  getOrTrainModel,
  getPublicModelInfo,
  trainBioacousticModel,
} from './mlModel.js';

initDatabase();
const APPROVED_MANIFEST = ensureApprovedSampleFiles();
getOrTrainModel();

// Simple in-memory sliding-window rate limiter keyed by API key id
const rateLimitBuckets = new Map();
function checkRateLimit(keyId, limitPerMin) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (rateLimitBuckets.get(keyId) || []).filter((ts) => ts > windowStart);
  if (list.length >= limitPerMin) {
    return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((list[0] + 60_000 - now) / 1000) };
  }
  list.push(now);
  rateLimitBuckets.set(keyId, list);
  return { allowed: true, remaining: Math.max(0, limitPerMin - list.length), retryAfterSec: 0 };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.webm': 'audio/webm',
  '.ogg': 'audio/ogg',
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extraHeaders,
  });
  res.end(body);
}

function sendError(res, status, message, code = 'ERROR', extraHeaders = {}) {
  sendJson(res, status, { error: message, code }, extraHeaders);
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && (CONFIG.corsOrigins.includes('*') || CONFIG.corsOrigins.includes(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  } else if (!origin) {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-API-Key');
  res.setHeader('Access-Control-Expose-Headers', 'X-RateLimit-Remaining,X-CWS-Auth-Type');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > CONFIG.maxBodyBytes) {
        reject(Object.assign(new Error('Request payload exceeds 15 MB limit'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function logAudit(method, pathname, statusCode, authContext, startedAt) {
  if (!pathname.startsWith('/api/')) return;
  if (pathname === '/api/health' || pathname === '/api/audit-logs') return;
  try {
    db.prepare(`
      INSERT INTO api_audit_logs (method, path, status_code, auth_type, actor, duration_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      method,
      pathname,
      statusCode,
      authContext?.type || 'anonymous',
      authContext?.actor || 'public',
      Math.max(0, Date.now() - startedAt),
      new Date().toISOString()
    );
    // Keep audit table compact (latest 200 rows)
    db.exec(`
      DELETE FROM api_audit_logs
      WHERE id NOT IN (SELECT id FROM api_audit_logs ORDER BY id DESC LIMIT 200);
    `);
  } catch {
    // non-fatal
  }
}

function authenticateRequest(req) {
  const apiKeyHeader = req.headers['x-api-key'];
  if (apiKeyHeader && typeof apiKeyHeader === 'string') {
    const trimmed = apiKeyHeader.trim();
    const keyHash = hashToken(trimmed);
    const row = db.prepare('SELECT * FROM api_keys WHERE key_hash = ?').get(keyHash);
    if (!row) {
      return { error: 'Invalid API key', status: 401 };
    }
    if (row.revoked_at) {
      return { error: 'API key has been revoked', status: 403 };
    }
    const rl = checkRateLimit(row.id, Number(row.rate_limit_per_min || 60));
    if (!rl.allowed) {
      return { error: `Rate limit exceeded. Retry in ${rl.retryAfterSec}s`, status: 429, retryAfterSec: rl.retryAfterSec };
    }
    db.prepare('UPDATE api_keys SET usage_count = usage_count + 1, last_used_at = ? WHERE id = ?').run(
      new Date().toISOString(),
      row.id
    );
    return {
      type: 'api_key',
      apiKeyId: row.id,
      apiKeyName: row.name,
      scopes: safeParseJson(row.scopes, ['read']),
      actor: `key:${row.name}`,
      rateLimitRemaining: rl.remaining,
    };
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!verifySessionSignature(token)) {
      return { error: 'Invalid or tampered session token', status: 401 };
    }
    const tokenHash = hashToken(token);
    const row = db.prepare(`
      SELECT s.expires_at, u.id, u.name, u.email, u.initials, u.role
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `).get(tokenHash);
    if (!row) {
      return { error: 'Session not found or logged out', status: 401 };
    }
    if (new Date(row.expires_at).getTime() < Date.now()) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return { error: 'Session expired. Please sign in again.', status: 401 };
    }
    return {
      type: 'session',
      tokenHash,
      user: {
        id: row.id,
        name: row.name,
        email: row.email,
        initials: row.initials,
        role: row.role,
      },
      scopes: ['read', 'write', 'analyze', 'admin'],
      actor: row.email,
    };
  }

  return { type: 'anonymous', scopes: [], actor: 'public' };
}

function hasScope(auth, requiredScope) {
  if (!auth || auth.type === 'anonymous') return false;
  if (auth.scopes.includes('admin')) return true;
  return auth.scopes.includes(requiredScope);
}

function buildMetricsPayload() {
  const settings = getSettingsMap();
  const detRows = db.prepare('SELECT * FROM detections').all();
  const confirmed = detRows.filter((r) => r.status === 'confirmed').length;
  const falsePos = detRows.filter((r) => r.status === 'false-positive').length;
  const pending = detRows.filter((r) => r.status === 'unverified').length;
  const birds = detRows.filter((r) => r.category === 'Bird').length;
  const animals = detRows.filter((r) => r.category === 'Animal').length;
  const encryptedCount = detRows.filter((r) => r.audio_encrypted === 1).length;
  const uploadedBytes = detRows.reduce((sum, r) => sum + Number(r.audio_size_bytes || 0), 0);
  const totalBytes = Number(settings.baseArchiveBytes || 12 * 1024 ** 3) + uploadedBytes;
  const archiveGb = totalBytes / (1024 ** 3);
  const verifiedTotal = confirmed + falsePos;
  const empiricalPrecision = verifiedTotal > 0 ? confirmed / verifiedTotal : 0.92;
  // Blend historical PR-AUC baseline (0.92) with live ecologist verification feedback
  const prAuc = Number(Math.min(0.99, Math.max(0.75, 0.92 * 0.8 + empiricalPrecision * 0.2)).toFixed(3));
  const avgConfidence = detRows.length
    ? Number((detRows.reduce((s, r) => s + Number(r.confidence || 0), 0) / detRows.length).toFixed(1))
    : 0;

  const activeKeys = db.prepare('SELECT COUNT(*) AS cnt FROM api_keys WHERE revoked_at IS NULL').get().cnt;
  const totalApiCalls = db.prepare('SELECT COALESCE(SUM(usage_count), 0) AS total FROM api_keys').get().total;
  const nodesOnline = db.prepare("SELECT COUNT(*) AS cnt FROM field_nodes WHERE status = 'Connected'").get().cnt;
  const nodesTotal = db.prepare('SELECT COUNT(*) AS cnt FROM field_nodes').get().cnt;

  return {
    prAuc,
    prAucDeltaPct: verifiedTotal > 0 ? Number(((prAuc - 0.908) * 100).toFixed(1)) : 1.2,
    validatedCalls: Number(settings.baseValidatedOffset || 1246) + confirmed,
    archiveSizeLabel: uploadedBytes > 1024 * 1024 ? `${archiveGb.toFixed(2)} GB` : '12 GB',
    uploadedBytes,
    encryptedClips: encryptedCount,
    totalDetections: detRows.length,
    confirmed,
    falsePositives: falsePos,
    pending,
    birdsCount: birds,
    animalsCount: animals,
    avgConfidence,
    activeApiKeys: activeKeys,
    totalApiCalls,
    nodesOnline,
    nodesTotal,
    weeklyTrend: [
      { day: 'Mon', birds: 128, animals: 36, accuracy: 91.2 },
      { day: 'Tue', birds: 151, animals: 41, accuracy: 91.8 },
      { day: 'Wed', birds: 142, animals: 36, accuracy: 92.1 },
      { day: 'Thu', birds: 169, animals: 46, accuracy: 92.6 },
      { day: 'Fri', birds: 194, animals: 52, accuracy: 93.0 },
      { day: 'Sat', birds: 198 + birds, animals: 49 + animals, accuracy: Number((prAuc * 100).toFixed(1)) },
    ],
  };
}

function formatNodeRow(row, gpsVisible) {
  return {
    id: row.id,
    name: row.name,
    zone: row.zone,
    location: row.location,
    coordinates: gpsVisible ? `${Number(row.lat).toFixed(2)}° N, ${Number(row.lng).toFixed(2)}° E` : '••.••° N, ••.••° E',
    lat: gpsVisible ? Number(row.lat) : null,
    lng: gpsVisible ? Number(row.lng) : null,
    status: row.status,
    battery: Number(row.battery),
    sampleRate: row.sample_rate,
    micGainDb: Number(row.mic_gain_db),
    recordingsToday: Number(row.recordings_today),
    lastSyncAt: row.last_sync_at,
  };
}

function formatApiKeyRow(row) {
  return {
    id: row.id,
    name: row.name,
    keyPrefix: row.key_prefix,
    scopes: safeParseJson(row.scopes, ['read']),
    rateLimitPerMin: Number(row.rate_limit_per_min),
    usageCount: Number(row.usage_count),
    lastUsedAt: row.last_used_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
    status: row.revoked_at ? 'revoked' : 'active',
  };
}

function csvEscape(value) {
  const s = String(value ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

function decodeBase64Audio(dataUrlOrBase64, fallbackMime = 'audio/wav') {
  if (!dataUrlOrBase64 || typeof dataUrlOrBase64 !== 'string') return null;
  let mime = fallbackMime;
  let b64 = dataUrlOrBase64.trim();
  const dataUrlMatch = b64.match(/^data:([^;]+);base64,(.+)$/i);
  if (dataUrlMatch) {
    mime = dataUrlMatch[1];
    b64 = dataUrlMatch[2];
  }
  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length === 0) return null;
  return { buffer, mime };
}

function saveAudioFile(detectionId, audioData, encrypt) {
  if (!audioData || !audioData.buffer) {
    return { audioPath: null, audioMime: null, audioEncrypted: 0, audioSizeBytes: 0 };
  }
  const ext = audioData.mime.includes('mpeg')
    ? 'mp3'
    : audioData.mime.includes('webm')
      ? 'webm'
      : audioData.mime.includes('ogg')
        ? 'ogg'
        : 'wav';
  const fileName = `${detectionId}.${ext}${encrypt ? '.enc' : ''}`;
  const fullPath = path.join(STORAGE_DIR, fileName);
  const bytesToWrite = encrypt ? encryptBuffer(audioData.buffer) : audioData.buffer;
  fs.writeFileSync(fullPath, bytesToWrite);
  return {
    audioPath: fileName,
    audioMime: audioData.mime,
    audioEncrypted: encrypt ? 1 : 0,
    audioSizeBytes: audioData.buffer.length,
  };
}

function serveStaticFile(pathname, res) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 200, {
      service: 'CWS Bioacoustics API',
      status: 'running',
      note: 'Frontend dist/ not built yet. Run npm run build or use Vite dev server.',
    });
    return;
  }
  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let target = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    target = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(target).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  });
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const startedAt = Date.now();
  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const method = req.method || 'GET';

  applyCors(req, res);
  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  let auth = { type: 'anonymous', scopes: [], actor: 'public' };
  const finish = (status, payload, headers = {}) => {
    logAudit(method, pathname, status, auth, startedAt);
    sendJson(res, status, payload, {
      'X-CWS-Auth-Type': auth.type || 'anonymous',
      ...(auth.rateLimitRemaining !== undefined ? { 'X-RateLimit-Remaining': String(auth.rateLimitRemaining) } : {}),
      ...headers,
    });
  };
  const fail = (status, message, code = 'ERROR', headers = {}) => {
    logAudit(method, pathname, status, auth, startedAt);
    sendError(res, status, message, code, headers);
  };

  try {
    if (!pathname.startsWith('/api/')) {
      return serveStaticFile(pathname, res);
    }

    // Authenticate request (if credentials were supplied)
    if (req.headers['x-api-key'] || req.headers.authorization) {
      const result = authenticateRequest(req);
      if (result.error) {
        return fail(
          result.status || 401,
          result.error,
          result.status === 429 ? 'RATE_LIMITED' : 'UNAUTHORIZED',
          result.retryAfterSec ? { 'Retry-After': String(result.retryAfterSec) } : {}
        );
      }
      auth = result;
    }

    // === HEALTH ===
    if (pathname === '/api/health' && method === 'GET') {
      return finish(200, {
        status: 'ok',
        service: 'cws-bioacoustics-api',
        version: '1.0.0',
        timestamp: new Date().toISOString(),
        uptimeSec: Math.round(process.uptime()),
        database: 'sqlite (WAL)',
        encryption: 'AES-256-GCM',
      });
    }

    // === AUTH ===
    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = await readJsonBody(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) {
        return fail(400, 'Email and password are required', 'VALIDATION_ERROR');
      }
      const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return fail(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
      }
      const session = createSessionToken(user.id);
      db.prepare(`
        INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(session.tokenHash, user.id, session.expiresAt, new Date().toISOString());
      auth = { type: 'session', actor: user.email, scopes: ['read', 'write', 'analyze', 'admin'] };
      return finish(200, {
        token: session.token,
        expiresAt: session.expiresAt,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          initials: user.initials,
          role: user.role,
        },
      });
    }

    if (pathname === '/api/auth/register' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const role = String(body.role || 'Field Bioacoustician').trim();
      if (!name || !email || password.length < 6) {
        return fail(400, 'Name, valid email, and password (min 6 chars) are required', 'VALIDATION_ERROR');
      }
      const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get(email);
      if (existing) {
        return fail(409, 'An account with this email already exists', 'EMAIL_EXISTS');
      }
      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const initials = makeInitials(name);
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO users (id, name, email, initials, role, password_hash, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, name, email, initials, role, hashPassword(password), now);
      const session = createSessionToken(id);
      db.prepare(`
        INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(session.tokenHash, id, session.expiresAt, now);
      auth = { type: 'session', actor: email, scopes: ['read', 'write', 'analyze', 'admin'] };
      return finish(201, {
        token: session.token,
        expiresAt: session.expiresAt,
        user: { id, name, email, initials, role },
      });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      if (auth.type === 'session' && auth.tokenHash) {
        db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(auth.tokenHash);
      }
      return finish(200, { ok: true });
    }

    if (pathname === '/api/auth/me' && method === 'GET') {
      if (auth.type !== 'session') {
        return fail(401, 'Not authenticated', 'UNAUTHORIZED');
      }
      return finish(200, { user: auth.user });
    }

    // === API KEY MANAGEMENT ===
    if (pathname === '/api/api-keys' && method === 'GET') {
      if (auth.type !== 'session') {
        return fail(401, 'Sign in with a researcher session to view API keys', 'AUTH_REQUIRED');
      }
      const rows = db.prepare('SELECT * FROM api_keys ORDER BY created_at DESC').all();
      return finish(200, { keys: rows.map(formatApiKeyRow) });
    }

    if (pathname === '/api/api-keys' && method === 'POST') {
      if (auth.type !== 'session') {
        return fail(401, 'Sign in with a researcher session to generate API keys', 'AUTH_REQUIRED');
      }
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      const env = body.environment === 'field' ? 'field' : 'live';
      const allowedScopes = ['read', 'write', 'analyze', 'admin'];
      const rawScopes = Array.isArray(body.scopes) ? body.scopes : ['read', 'analyze'];
      const scopes = rawScopes.filter((s) => allowedScopes.includes(s));
      const rateLimitPerMin = Math.max(10, Math.min(600, Number(body.rateLimitPerMin) || 60));
      if (!name) return fail(400, 'API key name is required', 'VALIDATION_ERROR');
      if (scopes.length === 0) return fail(400, 'At least one valid scope is required', 'VALIDATION_ERROR');

      const generated = generateApiKey(env);
      const id = `key-${crypto.randomUUID().slice(0, 8)}`;
      const now = new Date().toISOString();
      db.prepare(`
        INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, rate_limit_per_min, usage_count, created_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
      `).run(id, name, generated.keyPrefix, generated.keyHash, JSON.stringify(scopes), rateLimitPerMin, auth.user.id, now);
      const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
      return finish(201, {
        key: formatApiKeyRow(row),
        secret: generated.rawKey, // Returned ONCE at creation!
      });
    }

    const revokeMatch = pathname.match(/^\/api\/api-keys\/([^/]+)\/revoke$/);
    if (revokeMatch && method === 'POST') {
      if (auth.type !== 'session') return fail(401, 'Authentication required', 'AUTH_REQUIRED');
      const id = decodeURIComponent(revokeMatch[1]);
      const row = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
      if (!row) return fail(404, 'API key not found', 'NOT_FOUND');
      const now = new Date().toISOString();
      db.prepare('UPDATE api_keys SET revoked_at = ? WHERE id = ?').run(now, id);
      return finish(200, { key: formatApiKeyRow({ ...row, revoked_at: now }) });
    }

    const keyDelMatch = pathname.match(/^\/api\/api-keys\/([^/]+)$/);
    if (keyDelMatch && method === 'DELETE') {
      if (auth.type !== 'session') return fail(401, 'Authentication required', 'AUTH_REQUIRED');
      const id = decodeURIComponent(keyDelMatch[1]);
      db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);
      return finish(200, { deleted: true, id });
    }

    if (pathname === '/api/audit-logs' && method === 'GET') {
      if (auth.type !== 'session' && !hasScope(auth, 'admin')) {
        return fail(401, 'Authentication required', 'AUTH_REQUIRED');
      }
      const limit = Math.max(1, Math.min(100, Number(parsedUrl.searchParams.get('limit')) || 30));
      const logs = db.prepare('SELECT * FROM api_audit_logs ORDER BY id DESC LIMIT ?').all(limit);
      return finish(200, { logs });
    }

    // === VERSIONED PUBLIC DEVELOPER API (/api/v1/*) — STRICTLY REQUIRES API KEY OR SESSION ===
    if (pathname.startsWith('/api/v1/')) {
      if (auth.type === 'anonymous') {
        return fail(401, 'Missing X-API-Key header or Bearer session token', 'API_KEY_REQUIRED');
      }
      if (pathname === '/api/v1/species' && method === 'GET') {
        if (!hasScope(auth, 'read')) return fail(403, 'Insufficient scope (requires read)', 'FORBIDDEN');
        const rows = db.prepare('SELECT * FROM species ORDER BY name ASC').all().map(formatSpeciesRow);
        return finish(200, { version: 'v1', count: rows.length, data: rows });
      }
      if (pathname === '/api/v1/detections' && method === 'GET') {
        if (!hasScope(auth, 'read')) return fail(403, 'Insufficient scope (requires read)', 'FORBIDDEN');
        const rows = db.prepare('SELECT * FROM detections ORDER BY created_at DESC LIMIT 100').all().map(formatDetectionRow);
        return finish(200, { version: 'v1', count: rows.length, data: rows });
      }
      if (pathname === '/api/v1/nodes' && method === 'GET') {
        if (!hasScope(auth, 'read')) return fail(403, 'Insufficient scope (requires read)', 'FORBIDDEN');
        const settings = getSettingsMap();
        const gpsAllowed = Boolean(settings.gpsVisible) && hasScope(auth, 'admin');
        const rows = db.prepare('SELECT * FROM field_nodes ORDER BY id ASC').all().map((r) => formatNodeRow(r, gpsAllowed));
        return finish(200, { version: 'v1', count: rows.length, data: rows });
      }
      if (pathname === '/api/v1/metrics' && method === 'GET') {
        if (!hasScope(auth, 'read')) return fail(403, 'Insufficient scope (requires read)', 'FORBIDDEN');
        return finish(200, { version: 'v1', data: buildMetricsPayload() });
      }
      if (pathname === '/api/v1/analyze' && method === 'POST') {
        if (!hasScope(auth, 'analyze')) return fail(403, 'Insufficient scope (requires analyze)', 'FORBIDDEN');
        const body = await readJsonBody(req);
        const audioData = body.audioBase64 ? decodeBase64Audio(body.audioBase64, body.mimeType || 'audio/wav') : null;
        const analysis = analyzeAudioSample({
          buffer: audioData?.buffer || null,
          filename: String(body.filename || ''),
          clientFeatures: body.features || null,
          preferredSpeciesId: body.preferredSpeciesId || null,
        });
        const settings = getSettingsMap();
        return finish(200, {
          version: 'v1',
          matched: analysis.confidence >= Number(settings.confidenceThreshold || 75),
          threshold: Number(settings.confidenceThreshold || 75),
          prediction: {
            speciesId: analysis.matchedSpecies.id,
            name: analysis.matchedSpecies.name,
            scientific: analysis.matchedSpecies.scientific,
            category: analysis.matchedSpecies.category,
            conservation: analysis.matchedSpecies.conservation,
            confidence: analysis.confidence,
          },
          candidates: analysis.candidates,
          telemetry: analysis.telemetry,
        });
      }
      return fail(404, 'Unknown v1 endpoint', 'NOT_FOUND');
    }

    // === SPECIES ===
    if (pathname === '/api/species' && method === 'GET') {
      const rows = db.prepare('SELECT * FROM species ORDER BY name ASC').all().map(formatSpeciesRow);
      return finish(200, { species: rows });
    }

    // === DETECTIONS ===
    if (pathname === '/api/detections' && method === 'GET') {
      const q = String(parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
      const category = String(parsedUrl.searchParams.get('category') || '').trim();
      const status = String(parsedUrl.searchParams.get('status') || '').trim();
      const node = String(parsedUrl.searchParams.get('node') || '').trim();

      let sql = 'SELECT * FROM detections WHERE 1=1';
      const params = [];
      if (q) {
        sql += ' AND (LOWER(name) LIKE ? OR LOWER(scientific) LIKE ? OR LOWER(node_id) LIKE ?)';
        const like = `%${q}%`;
        params.push(like, like, like);
      }
      if (category && category !== 'All') {
        sql += ' AND category = ?';
        params.push(category);
      }
      if (status && status !== 'All') {
        sql += ' AND status = ?';
        params.push(status);
      }
      if (node && node !== 'All') {
        sql += ' AND node_id = ?';
        params.push(node);
      }
      sql += ' ORDER BY created_at DESC';
      const rows = db.prepare(sql).all(...params).map(formatDetectionRow);
      return finish(200, { detections: rows });
    }

    if (pathname === '/api/detections' && method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return fail(400, 'Species / sound name is required', 'VALIDATION_ERROR');
      const settings = getSettingsMap();
      const category = body.category === 'Animal' ? 'Animal' : 'Bird';
      const scientific = String(body.scientific || (category === 'Bird' ? 'Avian vocalization' : 'Mammalian vocalization')).trim();
      const conservation = String(body.conservation || (category === 'Animal' ? 'Vulnerable' : 'Least Concern')).trim();
      const confidence = Number(Math.max(10, Math.min(99.9, Number(body.confidence) || 90)).toFixed(1));
      const nodeId = String(body.node || 'Node #04').trim();
      const source = String(body.source || 'Microphone').trim();
      const notes = String(body.notes || `Captured via ${source} (${settings.sampleRate}).`).trim();
      const status = body.status === 'confirmed' || body.status === 'false-positive'
        ? body.status
        : confidence >= Number(settings.confidenceThreshold || 75) && body.autoConfirm
          ? 'confirmed'
          : 'unverified';
      const image = body.image || (category === 'Bird' ? '/images/common-kingfisher.jpg' : '/images/asian-elephant.svg');
      const peakFreqKhz = Number(body.peakFreqKhz) || (category === 'Bird' ? 3.4 : 0.7);
      const peakTimeSec = Number(body.peakTimeSec) || 1.6;
      const peakDb = Number(body.peakDb) || -1.8;
      const bursts = Array.isArray(body.bursts) && body.bursts.length
        ? body.bursts
        : [
            { t: 0.9, f: peakFreqKhz * 0.95, rt: 0.18, rf: 0.7, amp: 0.8 },
            { t: peakTimeSec, f: peakFreqKhz, rt: 0.22, rf: 0.85, amp: 1.0 },
            { t: 3.3, f: peakFreqKhz * 1.04, rt: 0.2, rf: 0.75, amp: 0.84 },
          ];

      const id = `det-${crypto.randomUUID().slice(0, 8)}`;
      const audioData = body.audioBase64 ? decodeBase64Audio(body.audioBase64, body.audioMime || 'audio/webm') : null;
      const savedAudio = saveAudioFile(id, audioData, Boolean(settings.autoSaveRecordings));
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO detections (
          id, species_id, name, scientific, category, conservation, confidence, status,
          node_id, source, peak_freq_khz, peak_time_sec, peak_db, notes, image,
          audio_path, audio_mime, audio_encrypted, audio_size_bytes, bursts_json,
          verified_by, verified_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        body.speciesId || null,
        name,
        scientific,
        category,
        conservation,
        confidence,
        status,
        nodeId,
        source,
        peakFreqKhz,
        peakTimeSec,
        peakDb,
        notes,
        image,
        savedAudio.audioPath,
        savedAudio.audioMime,
        savedAudio.audioEncrypted,
        savedAudio.audioSizeBytes,
        JSON.stringify(bursts),
        status === 'confirmed' ? (auth.user?.name || 'Ecologist') : null,
        status === 'confirmed' ? now : null,
        now
      );
      const row = db.prepare('SELECT * FROM detections WHERE id = ?').get(id);
      return finish(201, { detection: formatDetectionRow(row), metrics: buildMetricsPayload() });
    }

    // === AUDIO ANALYZE (UPLOAD OR LIVE RECORDING) ===
    if (pathname === '/api/audio/analyze' && method === 'POST') {
      const body = await readJsonBody(req);
      const filename = String(body.filename || 'field-capture.wav');
      const source = String(body.source || 'Upload').trim();
      const nodeId = String(body.node || 'Node #04').trim();
      const audioData = body.audioBase64 ? decodeBase64Audio(body.audioBase64, body.mimeType || 'audio/wav') : null;

      const analysis = analyzeAudioSample({
        buffer: audioData?.buffer || null,
        filename,
        clientFeatures: body.features || null,
        preferredSpeciesId: body.preferredSpeciesId || null,
      });
      const settings = getSettingsMap();
      const sp = analysis.matchedSpecies;
      const id = `anl-${crypto.randomUUID().slice(0, 8)}`;
      const savedAudio = saveAudioFile(id, audioData, Boolean(settings.autoSaveRecordings));
      const now = new Date().toISOString();

      db.prepare(`
        INSERT INTO detections (
          id, species_id, name, scientific, category, conservation, confidence, status,
          node_id, source, peak_freq_khz, peak_time_sec, peak_db, notes, image,
          audio_path, audio_mime, audio_encrypted, audio_size_bytes, bursts_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'unverified', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        sp.id,
        sp.name,
        sp.scientific,
        sp.category,
        sp.conservation,
        analysis.confidence,
        nodeId,
        source,
        analysis.telemetry.peakFreqKhz,
        analysis.telemetry.peakTimeSec,
        analysis.telemetry.peakDb,
        `${sp.notes} [${source}: ${filename}]`,
        sp.image,
        savedAudio.audioPath,
        savedAudio.audioMime,
        savedAudio.audioEncrypted,
        savedAudio.audioSizeBytes,
        JSON.stringify(analysis.bursts),
        now
      );

      db.prepare('UPDATE field_nodes SET recordings_today = recordings_today + 1, last_sync_at = ? WHERE id = ?').run(now, nodeId);
      const row = db.prepare('SELECT * FROM detections WHERE id = ?').get(id);
      return finish(201, {
        detection: formatDetectionRow(row),
        candidates: analysis.candidates,
        telemetry: analysis.telemetry,
        matched: analysis.confidence >= Number(settings.confidenceThreshold || 75),
        metrics: buildMetricsPayload(),
      });
    }

    // === DETECTION AUDIO STREAM (DECRYPTS AES-256-GCM ON THE FLY) ===
    const audioMatch = pathname.match(/^\/api\/detections\/([^/]+)\/audio$/);
    if (audioMatch && method === 'GET') {
      const id = decodeURIComponent(audioMatch[1]);
      const row = db.prepare('SELECT audio_path, audio_mime, audio_encrypted FROM detections WHERE id = ?').get(id);
      if (!row || !row.audio_path) {
        return fail(404, 'No stored audio clip for this detection', 'NOT_FOUND');
      }
      const filePath = path.join(STORAGE_DIR, path.basename(row.audio_path));
      if (!fs.existsSync(filePath)) {
        return fail(404, 'Audio file missing from encrypted archive', 'FILE_MISSING');
      }
      const diskBuf = fs.readFileSync(filePath);
      const plainBuf = row.audio_encrypted ? decryptBuffer(diskBuf) : diskBuf;
      res.writeHead(200, {
        'Content-Type': row.audio_mime || 'audio/wav',
        'Content-Length': String(plainBuf.length),
        'Accept-Ranges': 'bytes',
        'X-CWS-Encrypted': row.audio_encrypted ? 'AES-256-GCM' : 'none',
      });
      res.end(plainBuf);
      return;
    }

    // === VERIFY DETECTION ===
    const verifyMatch = pathname.match(/^\/api\/detections\/([^/]+)\/verify$/);
    if (verifyMatch && method === 'PATCH') {
      const id = decodeURIComponent(verifyMatch[1]);
      const body = await readJsonBody(req);
      const status = body.status;
      if (!['confirmed', 'false-positive', 'unverified'].includes(status)) {
        return fail(400, 'Status must be confirmed, false-positive, or unverified', 'VALIDATION_ERROR');
      }
      const existing = db.prepare('SELECT * FROM detections WHERE id = ?').get(id);
      if (!existing) return fail(404, 'Detection not found', 'NOT_FOUND');
      const now = status === 'unverified' ? null : new Date().toISOString();
      const verifier = status === 'unverified' ? null : (auth.user?.name || 'CWS Ecologist');
      db.prepare('UPDATE detections SET status = ?, verified_by = ?, verified_at = ? WHERE id = ?').run(
        status,
        verifier,
        now,
        id
      );
      const updated = db.prepare('SELECT * FROM detections WHERE id = ?').get(id);
      return finish(200, { detection: formatDetectionRow(updated), metrics: buildMetricsPayload() });
    }

    // === SINGLE DETECTION GET / DELETE ===
    const detMatch = pathname.match(/^\/api\/detections\/([^/]+)$/);
    if (detMatch) {
      const id = decodeURIComponent(detMatch[1]);
      if (method === 'GET') {
        const row = db.prepare('SELECT * FROM detections WHERE id = ?').get(id);
        if (!row) return fail(404, 'Detection not found', 'NOT_FOUND');
        return finish(200, { detection: formatDetectionRow(row) });
      }
      if (method === 'DELETE') {
        const row = db.prepare('SELECT audio_path FROM detections WHERE id = ?').get(id);
        if (!row) return fail(404, 'Detection not found', 'NOT_FOUND');
        if (row.audio_path) {
          const fp = path.join(STORAGE_DIR, path.basename(row.audio_path));
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        }
        db.prepare('DELETE FROM detections WHERE id = ?').run(id);
        return finish(200, { deleted: true, id, metrics: buildMetricsPayload() });
      }
    }

    // === METRICS ===
    if (pathname === '/api/metrics' && method === 'GET') {
      return finish(200, { metrics: buildMetricsPayload() });
    }

    // === FIELD NODES ===
    if (pathname === '/api/nodes' && method === 'GET') {
      const settings = getSettingsMap();
      const rows = db.prepare('SELECT * FROM field_nodes ORDER BY id ASC').all();
      return finish(200, { nodes: rows.map((r) => formatNodeRow(r, Boolean(settings.gpsVisible))) });
    }

    const syncMatch = pathname.match(/^\/api\/nodes\/([^/]+)\/sync$/);
    if (syncMatch && method === 'POST') {
      const nodeId = decodeURIComponent(syncMatch[1]);
      const row = db.prepare('SELECT * FROM field_nodes WHERE id = ?').get(nodeId);
      if (!row) return fail(404, 'Field node not found', 'NOT_FOUND');
      const now = new Date().toISOString();
      const nextBattery = Math.max(25, Math.min(100, Number(row.battery) + (Math.random() > 0.5 ? 0 : -1)));
      db.prepare("UPDATE field_nodes SET last_sync_at = ?, status = 'Connected', battery = ? WHERE id = ?").run(
        now,
        nextBattery,
        nodeId
      );
      const updated = db.prepare('SELECT * FROM field_nodes WHERE id = ?').get(nodeId);
      const settings = getSettingsMap();
      return finish(200, { node: formatNodeRow(updated, Boolean(settings.gpsVisible)) });
    }

    // === REPORTS & EXPORT ===
    if (pathname === '/api/reports/summary' && method === 'GET') {
      const category = String(parsedUrl.searchParams.get('category') || 'All');
      const rows = category === 'All'
        ? db.prepare('SELECT * FROM detections ORDER BY confidence DESC').all()
        : db.prepare('SELECT * FROM detections WHERE category = ? ORDER BY confidence DESC').all(category);
      return finish(200, {
        category,
        items: rows.map(formatDetectionRow),
        metrics: buildMetricsPayload(),
      });
    }

    if (pathname === '/api/reports/export' && method === 'GET') {
      const format = String(parsedUrl.searchParams.get('format') || 'csv').toLowerCase();
      const category = String(parsedUrl.searchParams.get('category') || 'All');
      const rows = category === 'All'
        ? db.prepare('SELECT * FROM detections ORDER BY created_at DESC').all().map(formatDetectionRow)
        : db.prepare('SELECT * FROM detections WHERE category = ? ORDER BY created_at DESC').all(category).map(formatDetectionRow);

      if (format === 'json') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="cws-wildlife-report-${category.toLowerCase()}.json"`,
        });
        res.end(JSON.stringify({ exportedAt: new Date().toISOString(), category, count: rows.length, detections: rows }, null, 2));
        return;
      }

      const headers = ['ID', 'Species', 'Scientific Name', 'Category', 'Conservation', 'Confidence (%)', 'Status', 'Node', 'Peak (kHz)', 'Source', 'Timestamp'];
      const lines = [
        headers.join(','),
        ...rows.map((r) =>
          [
            r.id,
            r.name,
            r.scientific,
            r.category,
            r.conservation,
            r.confidence,
            r.status,
            r.node,
            r.peakFreqKhz,
            r.source,
            r.createdAt,
          ].map(csvEscape).join(',')
        ),
      ];
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="cws-wildlife-report-${category.toLowerCase()}.csv"`,
      });
      res.end(lines.join('\r\n'));
      return;
    }

    // === SETTINGS ===
    if (pathname === '/api/settings' && method === 'GET') {
      return finish(200, { settings: getSettingsMap() });
    }

    if (pathname === '/api/settings' && method === 'PUT') {
      const body = await readJsonBody(req);
      const allowed = ['gpsVisible', 'confidenceThreshold', 'sampleRate', 'autoSaveRecordings'];
      for (const k of allowed) {
        if (k in body) {
          if (k === 'confidenceThreshold') {
            setSettingValue(k, Math.max(50, Math.min(95, Number(body[k]) || 75)));
          } else {
            setSettingValue(k, body[k]);
          }
        }
      }
      const settings = getSettingsMap();
      const nodes = db.prepare('SELECT * FROM field_nodes ORDER BY id ASC').all().map((r) => formatNodeRow(r, Boolean(settings.gpsVisible)));
      return finish(200, { settings, nodes });
    }

    if (pathname === '/api/settings/reset' && method === 'POST') {
      seedDetectionsAndSettings();
      const detections = db.prepare('SELECT * FROM detections ORDER BY created_at DESC').all().map(formatDetectionRow);
      return finish(200, {
        settings: { ...DEFAULT_SETTINGS },
        detections,
        metrics: buildMetricsPayload(),
      });
    }

    // === PERMITTED REVIEWER SAMPLE CLIPS (NO CONFIDENTIAL LOCATIONS EXPOSED) ===
    if (pathname === '/api/samples' && method === 'GET') {
      return finish(200, {
        samples: APPROVED_MANIFEST.map(toReviewerSampleDto),
        privacyPolicy: 'location-redacted',
      });
    }

    const sampleAudioMatch = pathname.match(/^\/api\/samples\/([^/]+)\/audio$/);
    if (sampleAudioMatch && method === 'GET') {
      const clipId = decodeURIComponent(sampleAudioMatch[1]);
      const meta = APPROVED_MANIFEST.find((s) => s.clipId === clipId);
      if (!meta || !meta.permitted) {
        return fail(403, 'Access denied: only permitted sample inputs are allowed', 'FORBIDDEN_SAMPLE');
      }
      const filePath = path.join(SAMPLES_DIR, path.basename(meta.fileName));
      if (!fs.existsSync(filePath)) {
        return fail(404, 'Sample audio file missing', 'FILE_MISSING');
      }
      const buf = fs.readFileSync(filePath);
      res.writeHead(200, {
        'Content-Type': 'audio/wav',
        'Content-Length': String(buf.length),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=3600',
        'X-CWS-Clip-ID': meta.clipId,
        'X-CWS-Privacy': 'location-redacted',
      });
      res.end(buf);
      return;
    }

    const sampleAnalyzeMatch = pathname.match(/^\/api\/samples\/([^/]+)\/analyze$/);
    if (sampleAnalyzeMatch && method === 'POST') {
      const clipId = decodeURIComponent(sampleAnalyzeMatch[1]);
      const meta = APPROVED_MANIFEST.find((s) => s.clipId === clipId);
      if (!meta || !meta.permitted) {
        return fail(403, 'Access denied: only permitted sample inputs are allowed', 'FORBIDDEN_SAMPLE');
      }
      const filePath = path.join(SAMPLES_DIR, path.basename(meta.fileName));
      const buf = fs.readFileSync(filePath);
      const analysis = analyzeAudioSample({
        buffer: buf,
        filename: meta.fileName,
        preferredSpeciesId: meta.speciesId,
      });
      const settings = getSettingsMap();
      return finish(200, {
        clipId: meta.clipId,
        locationRedacted: true,
        matched: analysis.confidence >= Number(settings.confidenceThreshold || 75),
        threshold: Number(settings.confidenceThreshold || 75),
        prediction: {
          speciesId: analysis.matchedSpecies.id,
          name: analysis.matchedSpecies.name,
          scientific: analysis.matchedSpecies.scientific,
          category: analysis.matchedSpecies.category,
          conservation: analysis.matchedSpecies.conservation,
          confidence: analysis.confidence,
        },
        candidates: analysis.candidates,
        telemetry: analysis.telemetry,
        bursts: analysis.bursts,
      });
    }

    // === TRAINED BIOACOUSTIC AI MODEL ===
    if (pathname === '/api/model' && method === 'GET') {
      return finish(200, { model: getPublicModelInfo() });
    }

    if (pathname === '/api/model/train' && method === 'POST') {
      const body = await readJsonBody(req);
      const epochs = Math.max(20, Math.min(200, Number(body.epochs) || 90));
      trainBioacousticModel({ epochs, seed: Date.now() });
      return finish(200, { model: getPublicModelInfo() });
    }

    return fail(404, `Route not found: ${method} ${pathname}`, 'NOT_FOUND');
  } catch (err) {
    const status = err?.status || 500;
    return fail(status, err?.message || 'Internal server error', status === 413 ? 'PAYLOAD_TOO_LARGE' : 'INTERNAL_ERROR');
  }
});

server.listen(CONFIG.port, CONFIG.host, () => {
  console.log(`CWS Bioacoustics API server running at http://${CONFIG.host}:${CONFIG.port}`);
  console.log(`SQLite DB: ${path.resolve('./server/data/cws_bioacoustics.sqlite')}`);
  console.log(`Demo Researcher Login: phemanthsai2006@gmail.com / CwsHemanth@2026`);
});
