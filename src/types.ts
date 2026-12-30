export type NavTab = 'Home' | 'Reviewer' | 'Record' | 'Analyse' | 'Dataset' | 'Reports' | 'Settings';

export type VerificationStatus = 'unverified' | 'confirmed' | 'false-positive';

export type WildlifeCategory = 'Bird' | 'Animal';

export interface SpectrogramBurst {
  t: number;
  f: number;
  rt: number;
  rf: number;
  amp: number;
}

export interface SpeciesRecord {
  id: string;
  name: string;
  scientific: string;
  category: WildlifeCategory;
  conservation: string;
  image: string;
  peakFreqKhz: number;
  freqMinKhz: number;
  freqMaxKhz: number;
  callType: string;
  habitat: string;
  notes: string;
  bursts: SpectrogramBurst[];
}

export interface DetectionRecord {
  id: string;
  speciesId: string | null;
  name: string;
  scientific: string;
  category: WildlifeCategory;
  conservation: string;
  confidence: number;
  status: VerificationStatus;
  node: string;
  source: string;
  peakFreqKhz: number;
  peakTimeSec: number;
  peakDb: number;
  peakLabel: string;
  notes: string;
  image: string;
  hasAudio: boolean;
  audioUrl: string | null;
  audioMime: string | null;
  audioEncrypted: boolean;
  audioSizeBytes: number;
  bursts: SpectrogramBurst[];
  verifiedBy: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface AnalysisCandidate {
  speciesId: string;
  name: string;
  scientific: string;
  category: WildlifeCategory;
  confidence: number;
  peakFreqKhz: number;
  inBand: boolean;
}

export interface AnalysisTelemetry {
  peakFreqKhz: number;
  peakTimeSec: number;
  peakDb: number;
  durationSec: number;
  decodedFromWav: boolean;
  clientFeaturesUsed: boolean;
  modelVersion: string;
}

export interface FieldNodeRecord {
  id: string;
  name: string;
  zone: string;
  location: string;
  coordinates: string;
  lat: number | null;
  lng: number | null;
  status: string;
  battery: number;
  sampleRate: string;
  micGainDb: number;
  recordingsToday: number;
  lastSyncAt: string;
}

export interface MetricsPayload {
  prAuc: number;
  prAucDeltaPct: number;
  validatedCalls: number;
  archiveSizeLabel: string;
  uploadedBytes: number;
  encryptedClips: number;
  totalDetections: number;
  confirmed: number;
  falsePositives: number;
  pending: number;
  birdsCount: number;
  animalsCount: number;
  avgConfidence: number;
  activeApiKeys: number;
  totalApiCalls: number;
  nodesOnline: number;
  nodesTotal: number;
  weeklyTrend: { day: string; birds: number; animals: number; accuracy: number }[];
}

export interface AppSettings {
  gpsVisible: boolean;
  confidenceThreshold: number;
  sampleRate: string;
  autoSaveRecordings: boolean;
  baseValidatedOffset?: number;
  baseArchiveBytes?: number;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  rateLimitPerMin: number;
  usageCount: number;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  status: 'active' | 'revoked';
}

export interface AuditLogRecord {
  id: number;
  method: string;
  path: string;
  status_code: number;
  auth_type: string;
  actor: string;
  duration_ms: number;
  created_at: string;
}

export interface ReviewerSample {
  clipId: string;
  speciesId: string;
  title: string;
  name: string;
  scientific: string;
  category: WildlifeCategory;
  conservation: string;
  image: string;
  durationSec: number;
  sampleRate: number;
  sizeBytes: number;
  sha256Prefix: string;
  license: string;
  permitted: boolean;
  locationRedacted: boolean;
  notes: string;
  audioUrl: string;
}

export interface SampleAnalysisResult {
  clipId: string;
  locationRedacted: boolean;
  matched: boolean;
  threshold: number;
  prediction: {
    speciesId: string;
    name: string;
    scientific: string;
    category: WildlifeCategory;
    conservation: string;
    confidence: number;
  };
  candidates: AnalysisCandidate[];
  telemetry: AnalysisTelemetry & { usedTrainedModel?: boolean; features?: Record<string, number> };
  bursts: SpectrogramBurst[];
}

export interface TrainedModelInfo {
  version: string;
  architecture: string;
  trainedAt: string;
  epochs: number;
  trainCount: number;
  valCount: number;
  classes: string[];
  classLabels: string[];
  featureNames: string[];
  metrics: {
    valAccuracy: number;
    macroF1: number;
    prAuc: number;
    finalLoss: number;
  };
  perClass: {
    speciesId: string;
    name: string;
    precision: number;
    recall: number;
    f1: number;
    support: number;
  }[];
  confusionMatrix: number[][];
  lossHistory: { epoch: number; loss: number; accuracy: number }[];
  featureImportance: { name: string; weight: number }[];
}
