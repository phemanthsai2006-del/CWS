import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SERVER_DIR } from './config.js';

export const SAMPLES_DIR = path.join(SERVER_DIR, 'samples');
fs.mkdirSync(SAMPLES_DIR, { recursive: true });

export const APPROVED_SAMPLES = [
  {
    clipId: 'CWS-CLIP-001',
    fileName: 'CWS-CLIP-001_common-kingfisher.wav',
    speciesId: 'common-kingfisher',
    title: 'Common Kingfisher — Riparian Whistle',
    name: 'Common Kingfisher',
    scientific: 'Alcedo atthis',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/common-kingfisher.jpg',
    durationSec: 4.5,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Sharp, high-pitched "chee-kee" whistle bursts with clear narrowband peaks around 3.9–4.3 kHz.',
    synthType: 'kingfisher',
  },
  {
    clipId: 'CWS-CLIP-002',
    fileName: 'CWS-CLIP-002_indian-robin.wav',
    speciesId: 'indian-robin',
    title: 'Indian Robin — Territorial Trill',
    name: 'Indian Robin',
    scientific: 'Copsychus fulicatus',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/indian-robin.jpg',
    durationSec: 4.5,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Crisp melodious two-note trill phrases centered around 2.8–3.6 kHz with harmonic overtones.',
    synthType: 'robin',
  },
  {
    clipId: 'CWS-CLIP-003',
    fileName: 'CWS-CLIP-003_asian-koel.wav',
    speciesId: 'asian-koel',
    title: 'Asian Koel — Rising Ku-oo Series',
    name: 'Asian Koel',
    scientific: 'Eudynamys scolopaceus',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/asian-koel.svg',
    durationSec: 4.8,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Iconic ascending flute-like "ku-ooo" whistles stepping upward from 1.2 kHz to 2.2 kHz.',
    synthType: 'koel',
  },
  {
    clipId: 'CWS-CLIP-004',
    fileName: 'CWS-CLIP-004_rose-ringed-parakeet.wav',
    speciesId: 'rose-ringed-parakeet',
    title: 'Rose-ringed Parakeet — Flight Call',
    name: 'Rose-ringed Parakeet',
    scientific: 'Psittacula krameri',
    category: 'Bird',
    conservation: 'Least Concern',
    image: '/images/rose-ringed-parakeet.svg',
    durationSec: 4.2,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Distinctive bright harmonic screech calls with rich broadband energy from 2.4–6.2 kHz.',
    synthType: 'parakeet',
  },
  {
    clipId: 'CWS-CLIP-005',
    fileName: 'CWS-CLIP-005_asian-elephant.wav',
    speciesId: 'asian-elephant',
    title: 'Asian Elephant — Low-Frequency Rumble',
    name: 'Asian Elephant',
    scientific: 'Elephas maximus',
    category: 'Animal',
    conservation: 'Endangered',
    image: '/images/asian-elephant.svg',
    durationSec: 5.0,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Deep low-frequency rumble with subtle trumpet harmonic envelope below 1.0 kHz.',
    synthType: 'elephant',
  },
  {
    clipId: 'CWS-CLIP-006',
    fileName: 'CWS-CLIP-006_indian-leopard.wav',
    speciesId: 'indian-leopard',
    title: 'Indian Leopard — Sawing Vocalization',
    name: 'Indian Leopard',
    scientific: 'Panthera pardus fusca',
    category: 'Animal',
    conservation: 'Vulnerable',
    image: '/images/indian-leopard.svg',
    durationSec: 4.6,
    sampleRate: 16000,
    license: 'CWS Permitted Sample Input • Reviewer Approved',
    permitted: true,
    notes: 'Rhythmic raspy inhale/exhale sawing pulses concentrated between 0.35–1.35 kHz.',
    synthType: 'leopard',
  },
];

// Deterministic PRNG so generated approved samples are reproducible across runs
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function envelope(localT, dur, attack = 0.03, release = 0.06) {
  if (localT < 0 || localT > dur) return 0;
  if (localT < attack) return Math.sin((localT / attack) * (Math.PI / 2));
  if (localT > dur - release) return Math.sin(((dur - localT) / release) * (Math.PI / 2));
  return 1;
}

export function synthesizeSpeciesSamples(synthType, sampleRate, durationSec, seed = 42, freqShift = 0) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(numSamples);
  const rand = mulberry32(seed);
  let phase1 = 0;
  let phase2 = 0;
  let phase3 = 0;
  let lpNoise = 0;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const rawNoise = rand() * 2 - 1;
    // Gentle filtered ambient forest breeze floor
    lpNoise = lpNoise * 0.94 + rawNoise * 0.06;
    let sig = lpNoise * 0.055;

    if (synthType === 'kingfisher') {
      const bursts = [
        { s: 0.45, d: 0.22, f0: 4100 + freqShift, f1: 3750 + freqShift },
        { s: 0.98, d: 0.20, f0: 4320 + freqShift, f1: 3920 + freqShift },
        { s: 1.92, d: 0.24, f0: 4480 + freqShift, f1: 4050 + freqShift },
        { s: 2.38, d: 0.19, f0: 4200 + freqShift, f1: 3820 + freqShift },
        { s: 3.30, d: 0.23, f0: 4380 + freqShift, f1: 3900 + freqShift },
        { s: 3.85, d: 0.18, f0: 4080 + freqShift, f1: 3680 + freqShift },
      ];
      for (const b of bursts) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const p = lt / b.d;
          const f = b.f0 + (b.f1 - b.f0) * p + Math.sin(lt * 70) * 90;
          phase1 += (2 * Math.PI * f) / sampleRate;
          phase2 += (2 * Math.PI * (f * 1.48)) / sampleRate;
          const env = envelope(lt, b.d, 0.015, 0.04);
          sig += (Math.sin(phase1) * 0.62 + Math.sin(phase2) * 0.16) * env;
        }
      }
    } else if (synthType === 'robin') {
      const notes = [
        { s: 0.35, d: 0.24, f0: 2950 + freqShift, f1: 3550 + freqShift },
        { s: 0.62, d: 0.20, f0: 3650 + freqShift, f1: 3100 + freqShift },
        { s: 1.35, d: 0.28, f0: 3150 + freqShift, f1: 3750 + freqShift },
        { s: 1.68, d: 0.22, f0: 3700 + freqShift, f1: 3000 + freqShift },
        { s: 2.55, d: 0.26, f0: 3080 + freqShift, f1: 3820 + freqShift },
        { s: 2.86, d: 0.24, f0: 3560 + freqShift, f1: 2920 + freqShift },
        { s: 3.62, d: 0.25, f0: 3250 + freqShift, f1: 3600 + freqShift },
      ];
      for (const b of notes) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const p = lt / b.d;
          const f = b.f0 + (b.f1 - b.f0) * p + Math.sin(lt * 115) * 140;
          phase1 += (2 * Math.PI * f) / sampleRate;
          phase2 += (2 * Math.PI * f * 2) / sampleRate;
          const env = envelope(lt, b.d, 0.02, 0.05);
          sig += (Math.sin(phase1) * 0.56 + Math.sin(phase2) * 0.14) * env;
        }
      }
    } else if (synthType === 'koel') {
      const phrases = [
        { s: 0.30, d: 0.68, f0: 1180 + freqShift, f1: 1580 + freqShift },
        { s: 1.35, d: 0.72, f0: 1320 + freqShift, f1: 1780 + freqShift },
        { s: 2.45, d: 0.76, f0: 1480 + freqShift, f1: 1980 + freqShift },
        { s: 3.55, d: 0.80, f0: 1620 + freqShift, f1: 2150 + freqShift },
      ];
      for (const b of phrases) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const p = lt / b.d;
          const f = p < 0.32 ? b.f0 - 110 * (p / 0.32) : b.f0 + (b.f1 - b.f0) * ((p - 0.32) / 0.68);
          phase1 += (2 * Math.PI * f) / sampleRate;
          phase2 += (2 * Math.PI * f * 2) / sampleRate;
          const env = envelope(lt, b.d, 0.05, 0.12);
          sig += (Math.sin(phase1) * 0.65 + Math.sin(phase2) * 0.18) * env;
        }
      }
    } else if (synthType === 'parakeet') {
      const screeches = [
        { s: 0.40, d: 0.32, f0: 3250 + freqShift, f1: 2800 + freqShift },
        { s: 1.12, d: 0.36, f0: 3550 + freqShift, f1: 2950 + freqShift },
        { s: 2.15, d: 0.34, f0: 3400 + freqShift, f1: 2720 + freqShift },
        { s: 2.95, d: 0.38, f0: 3680 + freqShift, f1: 3000 + freqShift },
        { s: 3.60, d: 0.28, f0: 3320 + freqShift, f1: 2860 + freqShift },
      ];
      for (const b of screeches) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const p = lt / b.d;
          const f = b.f0 + (b.f1 - b.f0) * p + Math.sin(lt * 180) * 180;
          phase1 += (2 * Math.PI * f) / sampleRate;
          phase2 += (2 * Math.PI * (f * 1.62)) / sampleRate;
          phase3 += (2 * Math.PI * (f * 0.58)) / sampleRate;
          const env = envelope(lt, b.d, 0.02, 0.06);
          const harmonic = Math.sin(phase1) * 0.34 + Math.sin(phase2) * 0.24 + Math.sin(phase3) * 0.22;
          const grit = Math.tanh(harmonic * 1.9);
          sig += (grit * 0.52 + rawNoise * 0.14) * env;
        }
      }
    } else if (synthType === 'elephant') {
      const rumbles = [
        { s: 0.25, d: 1.35, f0: 145 + freqShift * 0.15, f1: 118 + freqShift * 0.15 },
        { s: 1.95, d: 1.50, f0: 175 + freqShift * 0.15, f1: 132 + freqShift * 0.15 },
        { s: 3.75, d: 0.95, f0: 158 + freqShift * 0.15, f1: 122 + freqShift * 0.15 },
      ];
      for (const b of rumbles) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const p = lt / b.d;
          const f = b.f0 + (b.f1 - b.f0) * p + Math.sin(lt * 22) * 12;
          phase1 += (2 * Math.PI * f) / sampleRate;
          phase2 += (2 * Math.PI * f * 2.0) / sampleRate;
          phase3 += (2 * Math.PI * f * 3.0) / sampleRate;
          const env = envelope(lt, b.d, 0.16, 0.26);
          sig += (Math.sin(phase1) * 0.52 + Math.sin(phase2) * 0.26 + Math.sin(phase3) * 0.16 + lpNoise * 0.18) * env;
        }
      }
    } else if (synthType === 'leopard') {
      const saws = [
        { s: 0.35, d: 0.52, f0: 520 + freqShift * 0.3 },
        { s: 1.05, d: 0.50, f0: 470 + freqShift * 0.3 },
        { s: 1.80, d: 0.54, f0: 560 + freqShift * 0.3 },
        { s: 2.55, d: 0.52, f0: 495 + freqShift * 0.3 },
        { s: 3.30, d: 0.56, f0: 540 + freqShift * 0.3 },
      ];
      for (const b of saws) {
        const lt = t - b.s;
        if (lt >= 0 && lt <= b.d) {
          const env = envelope(lt, b.d, 0.06, 0.10);
          const sawMod = 0.55 + 0.45 * Math.sin(lt * 34);
          phase1 += (2 * Math.PI * (b.f0 + Math.sin(lt * 28) * 60)) / sampleRate;
          phase2 += (2 * Math.PI * (b.f0 * 1.8)) / sampleRate;
          sig += (Math.tanh((Math.sin(phase1) * 0.42 + Math.sin(phase2) * 0.20) * 1.7) * sawMod + lpNoise * 0.45 * sawMod) * env;
        }
      }
    }

    out[i] = Math.max(-0.98, Math.min(0.98, sig));
  }
  return out;
}

export function encodePcm16Wav(samples, sampleRate) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  return buf;
}

export function ensureApprovedSampleFiles() {
  const manifest = [];
  for (let i = 0; i < APPROVED_SAMPLES.length; i++) {
    const meta = APPROVED_SAMPLES[i];
    const filePath = path.join(SAMPLES_DIR, meta.fileName);
    if (!fs.existsSync(filePath)) {
      const pcm = synthesizeSpeciesSamples(meta.synthType, meta.sampleRate, meta.durationSec, 1001 + i * 97, 0);
      const wav = encodePcm16Wav(pcm, meta.sampleRate);
      fs.writeFileSync(filePath, wav);
    }
    const stat = fs.statSync(filePath);
    const sha256 = crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex').slice(0, 16);
    manifest.push({
      ...meta,
      sizeBytes: stat.size,
      sha256Prefix: sha256,
    });
  }
  return manifest;
}

/**
 * Privacy-safe public serializer for reviewer sample clips.
 * Deliberately excludes any location, GPS coordinates, site name, or node reference.
 */
export function toReviewerSampleDto(meta) {
  return {
    clipId: meta.clipId,
    speciesId: meta.speciesId,
    title: meta.title,
    name: meta.name,
    scientific: meta.scientific,
    category: meta.category,
    conservation: meta.conservation,
    image: meta.image,
    durationSec: meta.durationSec,
    sampleRate: meta.sampleRate,
    sizeBytes: meta.sizeBytes,
    sha256Prefix: meta.sha256Prefix,
    license: meta.license,
    permitted: true,
    locationRedacted: true,
    notes: meta.notes,
    audioUrl: `/api/samples/${encodeURIComponent(meta.clipId)}/audio`,
  };
}
