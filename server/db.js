import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { DB_PATH } from './config.js';
import { generateApiKey, hashPassword } from './security.js';

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export const SEED_SPECIES = [
  {
    id: 'common-kingfisher',
    name: 'Common Kingfisher',
    scientific: 'Alcedo atthis',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/common-kingfisher.jpg',
    peak_freq_khz: 4.2,
    freq_min_khz: 3.4,
    freq_max_khz: 6.2,
    call_type: 'High-pitched "chee-kee" whistle bursts',
    habitat: 'Riparian streams, forested wetlands & Bannerghatta lakes',
    notes: 'Sharp, high-pitched "chee-kee" whistle bursts along riparian corridor.',
    bursts: [
      { t: 0.6, f: 3.9, rt: 0.14, rf: 0.9, amp: 0.72 },
      { t: 1.1, f: 4.1, rt: 0.16, rf: 1.0, amp: 0.84 },
      { t: 2.3, f: 4.2, rt: 0.18, rf: 1.1, amp: 1.0 },
      { t: 3.0, f: 3.8, rt: 0.15, rf: 0.9, amp: 0.78 },
      { t: 3.8, f: 4.1, rt: 0.17, rf: 1.0, amp: 0.88 },
      { t: 4.4, f: 3.7, rt: 0.14, rf: 0.8, amp: 0.68 },
    ],
  },
  {
    id: 'indian-robin',
    name: 'Indian Robin',
    scientific: 'Copsychus fulicatus',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/indian-robin.jpg',
    peak_freq_khz: 3.4,
    freq_min_khz: 2.4,
    freq_max_khz: 4.8,
    call_type: 'Two-note territorial trill',
    habitat: 'Dry scrubland, open woodland edges & rocky clearings',
    notes: 'Crisp two-note territorial trill detected near scrubland edge.',
    bursts: [
      { t: 0.8, f: 3.1, rt: 0.18, rf: 0.7, amp: 0.76 },
      { t: 1.8, f: 3.4, rt: 0.22, rf: 0.85, amp: 1.0 },
      { t: 2.7, f: 3.2, rt: 0.18, rf: 0.75, amp: 0.82 },
      { t: 3.6, f: 3.5, rt: 0.20, rf: 0.8, amp: 0.90 },
      { t: 4.3, f: 3.0, rt: 0.16, rf: 0.7, amp: 0.70 },
    ],
  },
  {
    id: 'asian-koel',
    name: 'Asian Koel',
    scientific: 'Eudynamys scolopaceus',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/asian-koel.svg',
    peak_freq_khz: 1.9,
    freq_min_khz: 1.1,
    freq_max_khz: 2.9,
    call_type: 'Rising "ku-oo" harmonic whistle',
    habitat: 'Dense woodland canopy & semi-evergreen groves',
    notes: 'Rising "ku-oo" harmonic whistle series with strong fundamental band.',
    bursts: [
      { t: 0.9, f: 1.5, rt: 0.26, rf: 0.65, amp: 0.74 },
      { t: 2.0, f: 1.7, rt: 0.28, rf: 0.70, amp: 0.86 },
      { t: 3.1, f: 1.9, rt: 0.30, rf: 0.75, amp: 1.0 },
      { t: 4.1, f: 2.1, rt: 0.26, rf: 0.70, amp: 0.84 },
    ],
  },
  {
    id: 'rose-ringed-parakeet',
    name: 'Rose-ringed Parakeet',
    scientific: 'Psittacula krameri',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/rose-ringed-parakeet.svg',
    peak_freq_khz: 3.8,
    freq_min_khz: 2.1,
    freq_max_khz: 6.4,
    call_type: 'Broadband screech call',
    habitat: 'Moist deciduous forest canopy & hollow nesting trees',
    notes: 'Broadband screech call with dense upper-harmonic overtones.',
    bursts: [
      { t: 1.2, f: 3.8, rt: 0.24, rf: 1.4, amp: 1.0 },
      { t: 2.2, f: 3.6, rt: 0.20, rf: 1.2, amp: 0.85 },
      { t: 3.5, f: 3.9, rt: 0.22, rf: 1.3, amp: 0.90 },
      { t: 4.4, f: 3.5, rt: 0.18, rf: 1.1, amp: 0.75 },
    ],
  },
  {
    id: 'asian-elephant',
    name: 'Asian Elephant',
    scientific: 'Elephas maximus',
    category: 'Animal',
    conservation: 'Endangered',
    image: '/images/asian-elephant.svg',
    peak_freq_khz: 0.4,
    freq_min_khz: 0.05,
    freq_max_khz: 1.1,
    call_type: 'Infrasonic rumble & trumpet harmonics',
    habitat: 'Bannerghatta–Cauvery elephant movement corridor',
    notes: 'Low-frequency infrasonic rumble & trumpet harmonics along forest corridor.',
    bursts: [
      { t: 0.9, f: 0.5, rt: 0.36, rf: 0.55, amp: 0.78 },
      { t: 2.0, f: 0.4, rt: 0.42, rf: 0.60, amp: 1.0 },
      { t: 3.7, f: 0.6, rt: 0.34, rf: 0.55, amp: 0.82 },
    ],
  },
  {
    id: 'indian-leopard',
    name: 'Indian Leopard',
    scientific: 'Panthera pardus fusca',
    category: 'Animal',
    conservation: 'Vulnerable',
    image: '/images/indian-leopard.svg',
    peak_freq_khz: 0.8,
    freq_min_khz: 0.3,
    freq_max_khz: 1.5,
    call_type: 'Territorial sawing vocalization',
    habitat: 'Rocky outcrops, bamboo thickets & forest edge',
    notes: 'Faint territorial sawing vocalization; below 75% auto-match threshold.',
    bursts: [
      { t: 1.5, f: 0.9, rt: 0.28, rf: 0.55, amp: 0.66 },
      { t: 3.6, f: 0.8, rt: 0.30, rf: 0.60, amp: 0.78 },
    ],
  },
];

export const SEED_NODES = [
  { id: 'Node #01', name: 'Riparian Creek Sensor', zone: 'Riparian Creek', location: 'Suvarnamukhi Stream', lat: 12.8421, lng: 77.5912, status: 'Connected', battery: 92, sample_rate: '48 kHz • 24-bit', mic_gain_db: 22, recordings_today: 118, offsetMin: 1 },
  { id: 'Node #02', name: 'Bamboo Grove Array', zone: 'Bamboo Grove', location: 'Bannerghatta East', lat: 12.8218, lng: 77.6245, status: 'Connected', battery: 79, sample_rate: '48 kHz • 24-bit', mic_gain_db: 24, recordings_today: 94, offsetMin: 4 },
  { id: 'Node #03', name: 'Scrub Edge Recorder', zone: 'Scrub Edge', location: 'Ragihalli Corridor', lat: 12.7904, lng: 77.6410, status: 'Standby', battery: 64, sample_rate: '44.1 kHz • 16-bit', mic_gain_db: 26, recordings_today: 71, offsetMin: 12 },
  { id: 'Node #04', name: 'Bannerghatta Core Unit', zone: 'Bannerghatta Core', location: 'Bannerghatta Forest Zone', lat: 12.8602, lng: 77.6104, status: 'Connected', battery: 87, sample_rate: '48 kHz • 24-bit', mic_gain_db: 24, recordings_today: 148, offsetMin: 2 },
];

export const DEFAULT_SETTINGS = {
  gpsVisible: false,
  confidenceThreshold: 75,
  sampleRate: '48 kHz • 24-bit',
  autoSaveRecordings: true,
  baseValidatedOffset: 1246, // Historical archive corpus before live DB rows
  baseArchiveBytes: 12 * 1024 * 1024 * 1024, // 12 GB encrypted field SD archive
};

export const SEED_DETECTIONS = [
  { speciesId: 'common-kingfisher', confidence: 96.3, status: 'unverified', node: 'Node #04', source: 'AudioMoth Field Recorder', peakFreq: 4.2, peakTime: 2.3, peakDb: -0.3, offsetMin: 0 },
  { speciesId: 'indian-robin', confidence: 98.7, status: 'confirmed', node: 'Node #04', source: 'AudioMoth Field Recorder', peakFreq: 3.4, peakTime: 1.8, peakDb: -1.1, offsetMin: 2 },
  { speciesId: 'asian-koel', confidence: 94.1, status: 'unverified', node: 'Node #02', source: 'Song Meter Mini', peakFreq: 1.9, peakTime: 3.1, peakDb: -2.0, offsetMin: 5 },
  { speciesId: 'rose-ringed-parakeet', confidence: 93.4, status: 'unverified', node: 'Node #01', source: 'AudioMoth Field Recorder', peakFreq: 3.8, peakTime: 1.2, peakDb: -1.5, offsetMin: 8 },
  { speciesId: 'asian-elephant', confidence: 91.8, status: 'confirmed', node: 'Node #03', source: 'Low-Freq Array', peakFreq: 0.4, peakTime: 2.0, peakDb: -3.2, offsetMin: 14 },
  { speciesId: 'indian-leopard', confidence: 68.5, status: 'unverified', node: 'Node #04', source: 'AudioMoth Field Recorder', peakFreq: 0.8, peakTime: 3.6, peakDb: -6.4, offsetMin: 22 },
];

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      initials TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Field Bioacoustician',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT UNIQUE NOT NULL,
      scopes TEXT NOT NULL,
      rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
      usage_count INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT,
      created_by TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS species (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      scientific TEXT NOT NULL,
      category TEXT NOT NULL,
      conservation TEXT NOT NULL,
      image TEXT NOT NULL,
      peak_freq_khz REAL NOT NULL,
      freq_min_khz REAL NOT NULL,
      freq_max_khz REAL NOT NULL,
      call_type TEXT NOT NULL,
      habitat TEXT NOT NULL,
      notes TEXT NOT NULL,
      bursts_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS detections (
      id TEXT PRIMARY KEY,
      species_id TEXT,
      name TEXT NOT NULL,
      scientific TEXT NOT NULL,
      category TEXT NOT NULL,
      conservation TEXT NOT NULL,
      confidence REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'unverified',
      node_id TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'Microphone',
      peak_freq_khz REAL NOT NULL DEFAULT 3.2,
      peak_time_sec REAL NOT NULL DEFAULT 1.5,
      peak_db REAL NOT NULL DEFAULT -1.8,
      notes TEXT NOT NULL,
      image TEXT NOT NULL,
      audio_path TEXT,
      audio_mime TEXT,
      audio_encrypted INTEGER NOT NULL DEFAULT 0,
      audio_size_bytes INTEGER NOT NULL DEFAULT 0,
      bursts_json TEXT NOT NULL,
      verified_by TEXT,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS field_nodes (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      zone TEXT NOT NULL,
      location TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      status TEXT NOT NULL,
      battery INTEGER NOT NULL,
      sample_rate TEXT NOT NULL,
      mic_gain_db INTEGER NOT NULL,
      recordings_today INTEGER NOT NULL,
      last_sync_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      path TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      auth_type TEXT NOT NULL,
      actor TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  seedInitialData();
}

export function seedDetectionsAndSettings() {
  const upsertSetting = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const now = new Date().toISOString();
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    upsertSetting.run(k, JSON.stringify(v), now);
  }

  db.exec('DELETE FROM detections;');
  const speciesById = new Map(SEED_SPECIES.map((s) => [s.id, s]));
  const insertDet = db.prepare(`
    INSERT INTO detections (
      id, species_id, name, scientific, category, conservation,
      confidence, status, node_id, source, peak_freq_khz, peak_time_sec, peak_db,
      notes, image, bursts_json, created_at, verified_by, verified_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of SEED_DETECTIONS) {
    const sp = speciesById.get(item.speciesId);
    if (!sp) continue;
    const createdAt = new Date(Date.now() - item.offsetMin * 60_000).toISOString();
    insertDet.run(
      item.speciesId,
      sp.id,
      sp.name,
      sp.scientific,
      sp.category,
      sp.conservation,
      item.confidence,
      item.status,
      item.node,
      item.source,
      item.peakFreq,
      item.peakTime,
      item.peakDb,
      sp.notes,
      sp.image,
      JSON.stringify(sp.bursts),
      createdAt,
      item.status === 'confirmed' ? 'Priya Hegde' : null,
      item.status === 'confirmed' ? createdAt : null
    );
  }
}

function seedInitialData() {
  const now = new Date().toISOString();

  // Ensure primary researcher account (phemanthsai2006@gmail.com) exists and is up to date
  const primaryUser = db.prepare('SELECT id FROM users WHERE LOWER(email) = ?').get('phemanthsai2006@gmail.com');
  if (!primaryUser) {
    db.prepare(`
      INSERT INTO users (id, name, email, initials, role, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        email = excluded.email,
        initials = excluded.initials,
        role = excluded.role,
        password_hash = excluded.password_hash
    `).run(
      'usr-priya',
      'Hemanth Sai',
      'phemanthsai2006@gmail.com',
      'HS',
      'Lead Bioacoustician',
      hashPassword('CwsHemanth@2026'),
      now
    );
  }
  const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM users').get().cnt;
  if (userCount < 2) {
    db.prepare(`
      INSERT OR IGNORE INTO users (id, name, email, initials, role, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      'usr-arjun',
      'Arjun Rao',
      'arjun.rao@cwsindia.org',
      'AR',
      'Field Ecologist',
      hashPassword('Sparkshift@2026'),
      now
    );
  }

  // Seed species catalog
  const spCount = db.prepare('SELECT COUNT(*) AS cnt FROM species').get().cnt;
  if (spCount === 0) {
    const insertSp = db.prepare(`
      INSERT INTO species (
        id, name, scientific, category, conservation, image,
        peak_freq_khz, freq_min_khz, freq_max_khz, call_type, habitat, notes, bursts_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const sp of SEED_SPECIES) {
      insertSp.run(
        sp.id,
        sp.name,
        sp.scientific,
        sp.category,
        sp.conservation,
        sp.image,
        sp.peak_freq_khz,
        sp.freq_min_khz,
        sp.freq_max_khz,
        sp.call_type,
        sp.habitat,
        sp.notes,
        JSON.stringify(sp.bursts)
      );
    }
  }

  // Seed field nodes
  const nodeCount = db.prepare('SELECT COUNT(*) AS cnt FROM field_nodes').get().cnt;
  if (nodeCount === 0) {
    const insertNode = db.prepare(`
      INSERT INTO field_nodes (
        id, name, zone, location, lat, lng, status, battery,
        sample_rate, mic_gain_db, recordings_today, last_sync_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const n of SEED_NODES) {
      insertNode.run(
        n.id,
        n.name,
        n.zone,
        n.location,
        n.lat,
        n.lng,
        n.status,
        n.battery,
        n.sample_rate,
        n.mic_gain_db,
        n.recordings_today,
        new Date(Date.now() - n.offsetMin * 60_000).toISOString()
      );
    }
  }

  // Seed settings & detections if empty
  const detCount = db.prepare('SELECT COUNT(*) AS cnt FROM detections').get().cnt;
  const setCount = db.prepare('SELECT COUNT(*) AS cnt FROM settings').get().cnt;
  if (detCount === 0 || setCount === 0) {
    seedDetectionsAndSettings();
  }

  // Seed one initial API key record (metadata only; users generate fresh keys to view secret once)
  const keyCount = db.prepare('SELECT COUNT(*) AS cnt FROM api_keys').get().cnt;
  if (keyCount === 0) {
    const generated = generateApiKey('field');
    db.prepare(`
      INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes, rate_limit_per_min, usage_count, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `key-${crypto.randomUUID().slice(0, 8)}`,
      'Bannerghatta Node #04 Ingest',
      generated.keyPrefix,
      generated.keyHash,
      JSON.stringify(['read', 'analyze', 'write']),
      120,
      42,
      'usr-priya',
      now
    );
  }
}

export function getSettingsMap() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      map[r.key] = JSON.parse(r.value);
    } catch {
      map[r.key] = r.value;
    }
  }
  return map;
}

export function setSettingValue(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, JSON.stringify(value), new Date().toISOString());
}

export function formatSpeciesRow(row) {
  return {
    id: row.id,
    name: row.name,
    scientific: row.scientific,
    category: row.category,
    conservation: row.conservation,
    image: row.image,
    peakFreqKhz: row.peak_freq_khz,
    freqMinKhz: row.freq_min_khz,
    freqMaxKhz: row.freq_max_khz,
    callType: row.call_type,
    habitat: row.habitat,
    notes: row.notes,
    bursts: safeParseJson(row.bursts_json, []),
  };
}

export function formatDetectionRow(row) {
  const peakFreq = Number(row.peak_freq_khz ?? 3.2);
  const peakTime = Number(row.peak_time_sec ?? 1.5);
  const peakDb = Number(row.peak_db ?? -1.8);
  return {
    id: row.id,
    speciesId: row.species_id,
    name: row.name,
    scientific: row.scientific,
    category: row.category,
    conservation: row.conservation,
    confidence: Number(row.confidence),
    status: row.status,
    node: row.node_id,
    source: row.source,
    peakFreqKhz: peakFreq,
    peakTimeSec: peakTime,
    peakDb,
    peakLabel: `Peak: ${peakFreq.toFixed(1)} kHz @ ${peakTime.toFixed(1)}s • ${peakDb.toFixed(1)} dBFS`,
    notes: row.notes,
    image: row.image,
    hasAudio: Boolean(row.audio_path),
    audioUrl: row.audio_path ? `/api/detections/${row.id}/audio` : null,
    audioMime: row.audio_mime || null,
    audioEncrypted: Boolean(row.audio_encrypted),
    audioSizeBytes: Number(row.audio_size_bytes || 0),
    bursts: safeParseJson(row.bursts_json, []),
    verifiedBy: row.verified_by || null,
    verifiedAt: row.verified_at || null,
    createdAt: row.created_at,
  };
}

export function safeParseJson(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}
