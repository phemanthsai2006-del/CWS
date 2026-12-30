import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, '..');
export const SERVER_DIR = __dirname;
export const DATA_DIR = path.join(SERVER_DIR, 'data');
export const STORAGE_DIR = path.join(SERVER_DIR, 'storage');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');
export const DB_PATH = path.join(DATA_DIR, 'cws_bioacoustics.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(STORAGE_DIR, { recursive: true });

// Minimal .env loader (zero dependencies)
const envPath = path.join(ROOT_DIR, '.env');
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const secretsFile = path.join(DATA_DIR, '.secrets.json');
function loadOrCreateSecrets() {
  if (fs.existsSync(secretsFile)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(secretsFile, 'utf8'));
      if (parsed.tokenSecret && parsed.audioMasterKey) return parsed;
    } catch {
      // regenerate below
    }
  }
  const generated = {
    tokenSecret: crypto.randomBytes(32).toString('hex'),
    audioMasterKey: crypto.randomBytes(32).toString('hex'),
  };
  fs.writeFileSync(secretsFile, JSON.stringify(generated, null, 2), { mode: 0o600 });
  return generated;
}

const persistedSecrets = loadOrCreateSecrets();

export const CONFIG = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '127.0.0.1',
  tokenSecret: process.env.TOKEN_SECRET || persistedSecrets.tokenSecret,
  audioMasterKeyHex: process.env.AUDIO_MASTER_KEY || persistedSecrets.audioMasterKey,
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:4000,http://127.0.0.1:4000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  maxBodyBytes: 15 * 1024 * 1024, // 15 MB for audio uploads
  sessionTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
};
