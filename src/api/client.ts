import type {
  AnalysisCandidate,
  AnalysisTelemetry,
  ApiKeyRecord,
  AppSettings,
  AuditLogRecord,
  AuthUser,
  DetectionRecord,
  FieldNodeRecord,
  MetricsPayload,
  ReviewerSample,
  SampleAnalysisResult,
  SpeciesRecord,
  TrainedModelInfo,
  VerificationStatus,
} from '../types';

const TOKEN_STORAGE_KEY = 'cws_session_token';

export function getStoredToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore storage restrictions
  }
}

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  customHeaders: Record<string, string> = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };
  if (token && !customHeaders['X-API-Key'] && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
  });

  const text = await res.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = {};
  }

  if (!res.ok) {
    throw new ApiError(
      String(data.error || `Request failed (${res.status})`),
      res.status,
      String(data.code || 'API_ERROR')
    );
  }
  return data as T;
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
  return new Date(iso).toLocaleDateString();
}

export function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read audio file'));
    reader.readAsDataURL(blob);
  });
}

export async function extractClientAudioFeatures(
  blob: Blob
): Promise<{ peakFreqKhz: number; peakTimeSec: number; peakDb: number; durationSec: number } | null> {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    const arrayBuffer = await blob.arrayBuffer();
    const ctx = new AudioCtx();
    try {
      const audioBuf = await ctx.decodeAudioData(arrayBuffer);
      const sr = audioBuf.sampleRate;
      const data = audioBuf.getChannelData(0);
      const durationSec = Number(audioBuf.duration.toFixed(2));
      const maxSamples = Math.min(data.length, sr * 5);
      const winSize = 256;
      const cols = 48;
      const rows = 32;
      let peakVal = 0;
      let peakFreqKhz = 3.2;
      let peakTimeSec = 1.5;

      for (let c = 0; c < cols; c++) {
        const start = Math.floor((c / cols) * Math.max(1, maxSamples - winSize));
        for (let r = 0; r < rows; r++) {
          const targetFreq = 250 + ((rows - 1 - r) / (rows - 1)) * 7500;
          const omega = (2 * Math.PI * targetFreq) / sr;
          let re = 0;
          let im = 0;
          for (let n = 0; n < winSize; n += 2) {
            const s = data[start + n] || 0;
            const hann = 0.5 * (1 - Math.cos((2 * Math.PI * n) / winSize));
            re += s * hann * Math.cos(omega * n);
            im -= s * hann * Math.sin(omega * n);
          }
          const mag = Math.hypot(re, im) / (winSize / 2);
          if (mag > peakVal) {
            peakVal = mag;
            peakFreqKhz = targetFreq / 1000;
            peakTimeSec = (c / (cols - 1)) * Math.min(5, durationSec || 5);
          }
        }
      }
      const peakDb = Math.max(-42, Math.min(-0.1, 20 * Math.log10(Math.max(0.01, peakVal))));
      return {
        peakFreqKhz: Number(peakFreqKhz.toFixed(2)),
        peakTimeSec: Number(peakTimeSec.toFixed(2)),
        peakDb: Number(peakDb.toFixed(1)),
        durationSec,
      };
    } finally {
      await ctx.close().catch(() => {});
    }
  } catch {
    return null;
  }
}

export const api = {
  health: () =>
    apiRequest<{ status: string; version: string; database: string; encryption: string; uptimeSec: number }>(
      '/api/health'
    ),

  // Auth
  login: async (email: string, password: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser; expiresAt: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(res.token);
    return res;
  },
  register: async (name: string, email: string, password: string, role?: string) => {
    const res = await apiRequest<{ token: string; user: AuthUser; expiresAt: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, role }),
    });
    setStoredToken(res.token);
    return res;
  },
  logout: async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },
  me: () => apiRequest<{ user: AuthUser }>('/api/auth/me'),

  // Catalog & Data
  getSpecies: () => apiRequest<{ species: SpeciesRecord[] }>('/api/species'),
  getDetections: (params?: { q?: string; category?: string; status?: string; node?: string }) => {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.category && params.category !== 'All') sp.set('category', params.category);
    if (params?.status && params.status !== 'All') sp.set('status', params.status);
    if (params?.node && params.node !== 'All') sp.set('node', params.node);
    const qs = sp.toString();
    return apiRequest<{ detections: DetectionRecord[] }>(`/api/detections${qs ? `?${qs}` : ''}`);
  },
  createDetection: (payload: {
    name: string;
    scientific?: string;
    category: 'Bird' | 'Animal';
    node?: string;
    source?: string;
    confidence?: number;
    notes?: string;
    autoConfirm?: boolean;
    audioBase64?: string;
    audioMime?: string;
    peakFreqKhz?: number;
    peakTimeSec?: number;
    peakDb?: number;
  }) =>
    apiRequest<{ detection: DetectionRecord; metrics: MetricsPayload }>('/api/detections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  verifyDetection: (id: string, status: VerificationStatus) =>
    apiRequest<{ detection: DetectionRecord; metrics: MetricsPayload }>(
      `/api/detections/${encodeURIComponent(id)}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    ),
  deleteDetection: (id: string) =>
    apiRequest<{ deleted: boolean; id: string; metrics: MetricsPayload }>(
      `/api/detections/${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    ),

  analyzeAudio: (payload: {
    filename: string;
    source: string;
    node: string;
    audioBase64?: string;
    mimeType?: string;
    features?: { peakFreqKhz: number; peakTimeSec: number; peakDb: number; durationSec: number } | null;
    preferredSpeciesId?: string;
  }) =>
    apiRequest<{
      detection: DetectionRecord;
      candidates: AnalysisCandidate[];
      telemetry: AnalysisTelemetry;
      matched: boolean;
      metrics: MetricsPayload;
    }>('/api/audio/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Metrics & Nodes
  getMetrics: () => apiRequest<{ metrics: MetricsPayload }>('/api/metrics'),
  getNodes: () => apiRequest<{ nodes: FieldNodeRecord[] }>('/api/nodes'),
  syncNode: (id: string) =>
    apiRequest<{ node: FieldNodeRecord }>(`/api/nodes/${encodeURIComponent(id)}/sync`, {
      method: 'POST',
    }),

  // Settings
  getSettings: () => apiRequest<{ settings: AppSettings }>('/api/settings'),
  updateSettings: (partial: Partial<AppSettings>) =>
    apiRequest<{ settings: AppSettings; nodes: FieldNodeRecord[] }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(partial),
    }),
  resetDemoData: () =>
    apiRequest<{ settings: AppSettings; detections: DetectionRecord[]; metrics: MetricsPayload }>(
      '/api/settings/reset',
      { method: 'POST' }
    ),

  // API Keys & Audit Logs
  listApiKeys: () => apiRequest<{ keys: ApiKeyRecord[] }>('/api/api-keys'),
  createApiKey: (payload: {
    name: string;
    environment: 'live' | 'field';
    scopes: string[];
    rateLimitPerMin: number;
  }) =>
    apiRequest<{ key: ApiKeyRecord; secret: string }>('/api/api-keys', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  revokeApiKey: (id: string) =>
    apiRequest<{ key: ApiKeyRecord }>(`/api/api-keys/${encodeURIComponent(id)}/revoke`, {
      method: 'POST',
    }),
  deleteApiKey: (id: string) =>
    apiRequest<{ deleted: boolean; id: string }>(`/api/api-keys/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getAuditLogs: (limit = 20) => apiRequest<{ logs: AuditLogRecord[] }>(`/api/audit-logs?limit=${limit}`),
  testPublicApiKey: (apiKey: string, endpoint = '/api/v1/detections') =>
    apiRequest<{ version: string; count?: number; data: unknown }>(
      endpoint,
      { method: 'GET' },
      { 'X-API-Key': apiKey }
    ),

  // Permitted Reviewer Samples & Trained AI Model
  getSamples: () =>
    apiRequest<{ samples: ReviewerSample[]; privacyPolicy: string }>('/api/samples'),
  analyzeSampleClip: (clipId: string) =>
    apiRequest<SampleAnalysisResult>(`/api/samples/${encodeURIComponent(clipId)}/analyze`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),
  getModelInfo: () => apiRequest<{ model: TrainedModelInfo }>('/api/model'),
  trainModel: (epochs = 90) =>
    apiRequest<{ model: TrainedModelInfo }>('/api/model/train', {
      method: 'POST',
      body: JSON.stringify({ epochs }),
    }),
};
