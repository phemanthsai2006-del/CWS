import crypto from 'node:crypto';
import { CONFIG } from './config.js';

const AUDIO_KEY = Buffer.from(CONFIG.audioMasterKeyHex.slice(0, 64), 'hex');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(String(password), salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function createSessionToken(userId) {
  const nonce = crypto.randomBytes(24).toString('base64url');
  const payload = `${userId}.${Date.now()}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', CONFIG.tokenSecret)
    .update(payload)
    .digest('base64url');
  const token = `cwss_${payload}.${sig}`;
  return {
    token,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + CONFIG.sessionTtlMs).toISOString(),
  };
}

export function verifySessionSignature(token) {
  if (!token || !token.startsWith('cwss_')) return false;
  const body = token.slice(5);
  const lastDot = body.lastIndexOf('.');
  if (lastDot === -1) return false;
  const payload = body.slice(0, lastDot);
  const sig = body.slice(lastDot + 1);
  const expected = crypto
    .createHmac('sha256', CONFIG.tokenSecret)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateApiKey(env = 'live') {
  const prefixTag = env === 'field' ? 'cws_field_' : 'cws_live_';
  const secret = crypto.randomBytes(24).toString('base64url');
  const rawKey = `${prefixTag}${secret}`;
  const keyPrefix = `${rawKey.slice(0, prefixTag.length + 6)}…${rawKey.slice(-4)}`;
  return {
    rawKey,
    keyPrefix,
    keyHash: hashToken(rawKey),
  };
}

export function encryptBuffer(plainBuffer) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', AUDIO_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Format: [12-byte IV][16-byte AuthTag][Ciphertext]
  return Buffer.concat([iv, authTag, encrypted]);
}

export function decryptBuffer(packedBuffer) {
  if (!packedBuffer || packedBuffer.length < 28) {
    throw new Error('Encrypted payload is corrupted');
  }
  const iv = packedBuffer.subarray(0, 12);
  const authTag = packedBuffer.subarray(12, 28);
  const ciphertext = packedBuffer.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', AUDIO_KEY, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function makeInitials(name) {
  const parts = String(name || 'CWS')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'CW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
