import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Shield,
  Eye,
  ChevronDown,
  Menu,
  LogIn,
  LogOut,
  Settings,
  CheckCircle2,
  XCircle,
  HelpCircle,
  BarChart2,
  Check,
  X,
  AudioWaveform,
  Database,
  MapPin,
  BatteryCharging,
  Clock,
  ArrowRight,
  ChevronRight,
  Sprout,
  Plus,
  Trash2,
  Download,
  Lock,
  Play,
  Pause,
  FileText,
  Bird,
  RefreshCw,
  Headphones,
} from 'lucide-react';
import { api, formatRelativeTime, getStoredToken, setStoredToken } from './api/client';
import { Sidebar } from './components/Sidebar';
import { CaptureAudioCard } from './components/CaptureAudioCard';
import { SpectrogramCanvas } from './components/SpectrogramCanvas';
import { ApiKeysPanel } from './components/ApiKeysPanel';
import { ReviewerClipViewer } from './components/ReviewerClipViewer';
import { AiModelPanel } from './components/AiModelPanel';
import { AddDatasetModal, AuthModal, FieldMapModal } from './components/Modals';
import type {
  AnalysisCandidate,
  AnalysisTelemetry,
  AppSettings,
  AuthUser,
  DetectionRecord,
  FieldNodeRecord,
  MetricsPayload,
  NavTab,
  SpeciesRecord,
  VerificationStatus,
  WildlifeCategory,
} from './types';

interface ToastState {
  message: string;
  tone: 'ok' | 'err';
}

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('Home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [apiOnline, setApiOnline] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [datasetCategoryFilter, setDatasetCategoryFilter] = useState<'All' | WildlifeCategory>('All');
  const [reportFilter, setReportFilter] = useState<'All' | WildlifeCategory>('All');

  const [user, setUser] = useState<AuthUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>({
    gpsVisible: false,
    confidenceThreshold: 75,
    sampleRate: '48 kHz • 24-bit',
    autoSaveRecordings: true,
  });

  const [speciesList, setSpeciesList] = useState<SpeciesRecord[]>([]);
  const [detections, setDetections] = useState<DetectionRecord[]>([]);
  const [nodes, setNodes] = useState<FieldNodeRecord[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState('Node #04');
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);

  const [activeDetectionId, setActiveDetectionId] = useState<string>('');
  const [lastCandidates, setLastCandidates] = useState<AnalysisCandidate[]>([]);
  const [lastTelemetry, setLastTelemetry] = useState<AnalysisTelemetry | null>(null);
  const [specReadout, setSpecReadout] = useState('Peak: 4.2 kHz @ 2.3s • -0.3 dBFS');

  const [playingDetId, setPlayingDetId] = useState<string | null>(null);
  const detAudioRef = useRef<HTMLAudioElement | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((message: string, tone: 'ok' | 'err' = 'ok') => {
    setToast({ message, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  const refreshMetrics = useCallback(async () => {
    try {
      const m = await api.getMetrics();
      setMetrics(m.metrics);
    } catch {
      // ignore transient error
    }
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoadingInitial(true);
    try {
      const [, spRes, detRes, nodeRes, setRes, metRes] = await Promise.all([
        api.health(),
        api.getSpecies(),
        api.getDetections(),
        api.getNodes(),
        api.getSettings(),
        api.getMetrics(),
      ]);
      setApiOnline(true);
      setSpeciesList(spRes.species);
      setDetections(detRes.detections);
      setNodes(nodeRes.nodes);
      setSettings(setRes.settings);
      setMetrics(metRes.metrics);
      if (detRes.detections.length > 0) {
        setActiveDetectionId((prev) =>
          prev && detRes.detections.some((d) => d.id === prev) ? prev : detRes.detections[0].id
        );
      }

      if (getStoredToken()) {
        try {
          const me = await api.me();
          setUser(me.user);
        } catch {
          setStoredToken(null);
          setUser(null);
        }
      }
    } catch (err) {
      setApiOnline(false);
      notify(
        err instanceof Error
          ? `Backend offline: ${err.message}. Start server with "npm start".`
          : 'Could not reach CWS backend API',
        'err'
      );
    } finally {
      setLoadingInitial(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const activeDetection = useMemo(() => {
    return detections.find((d) => d.id === activeDetectionId) || detections[0] || null;
  }, [detections, activeDetectionId]);

  const selectedNode = useMemo(() => {
    return nodes.find((n) => n.id === selectedNodeId) || nodes[0] || null;
  }, [nodes, selectedNodeId]);

  const isMatched = useMemo(() => {
    if (!activeDetection) return false;
    return (
      activeDetection.confidence >= settings.confidenceThreshold &&
      activeDetection.status !== 'false-positive'
    );
  }, [activeDetection, settings.confidenceThreshold]);

  // Fixed dependency array includes confidenceThreshold!
  const statusBadge = useMemo(() => {
    if (!activeDetection) {
      return {
        label: 'Awaiting audio',
        icon: HelpCircle,
        cls: 'bg-[#192420] text-[#9CA3AF] border-[#22302A]',
      };
    }
    if (activeDetection.status === 'confirmed') {
      return {
        label: `Matched & Verified • ${activeDetection.confidence.toFixed(1)}%`,
        icon: CheckCircle2,
        cls: 'bg-[#142E24] text-[#BEFFDC] border-[#34D399]',
      };
    }
    if (activeDetection.status === 'false-positive') {
      return {
        label: 'Unmatched • False Positive',
        icon: XCircle,
        cls: 'bg-[#192420] text-[#FF5449] border-[#FF5449]',
      };
    }
    if (!isMatched) {
      return {
        label: `Unmatched (< ${settings.confidenceThreshold}%) • ${activeDetection.confidence.toFixed(1)}%`,
        icon: HelpCircle,
        cls: 'bg-[#192420] text-[#FF5449] border-[#FF5449]',
      };
    }
    return {
      label: `Matched • Confidence: ${activeDetection.confidence.toFixed(1)}%`,
      icon: CheckCircle2,
      cls: 'bg-[#142E24] text-[#BEFFDC] border-[#22302A]',
    };
  }, [activeDetection, isMatched, settings.confidenceThreshold]);

  const filteredRecent = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return detections.slice(0, 4);
    return detections.filter(
      (d) =>
        d.name.toLowerCase().includes(q) ||
        d.scientific.toLowerCase().includes(q) ||
        d.node.toLowerCase().includes(q)
    );
  }, [detections, searchQuery]);

  const filteredDataset = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return detections.filter((d) => {
      const catOk = datasetCategoryFilter === 'All' || d.category === datasetCategoryFilter;
      const qOk =
        !q ||
        d.name.toLowerCase().includes(q) ||
        d.scientific.toLowerCase().includes(q) ||
        d.node.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [detections, datasetCategoryFilter, searchQuery]);

  const updateSettingsPartial = async (partial: Partial<AppSettings>, toastMsg?: string) => {
    try {
      const res = await api.updateSettings(partial);
      setSettings(res.settings);
      setNodes(res.nodes);
      if (toastMsg) notify(toastMsg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update settings', 'err');
    }
  };

  const handleAnalyzeAudio = async (payload: {
    filename: string;
    source: string;
    node: string;
    audioBase64?: string;
    mimeType?: string;
    features?: { peakFreqKhz: number; peakTimeSec: number; peakDb: number; durationSec: number } | null;
    preferredSpeciesId?: string;
  }) => {
    const res = await api.analyzeAudio(payload);
    setDetections((prev) => [res.detection, ...prev]);
    setActiveDetectionId(res.detection.id);
    setLastCandidates(res.candidates);
    setLastTelemetry(res.telemetry);
    setMetrics(res.metrics);
    const nodeRes = await api.getNodes();
    setNodes(nodeRes.nodes);
  };

  const handleSaveClip = async (payload: {
    name: string;
    category: WildlifeCategory;
    node: string;
    source: string;
    audioBase64?: string;
    audioMime?: string;
    peakFreqKhz?: number;
    peakTimeSec?: number;
    peakDb?: number;
  }) => {
    const res = await api.createDetection({
      ...payload,
      confidence: 88.4,
      notes: `Recorded via ${payload.source} (${settings.sampleRate}).`,
    });
    setDetections((prev) => [res.detection, ...prev]);
    setActiveDetectionId(res.detection.id);
    setMetrics(res.metrics);
    notify(`Saved "${res.detection.name}" to SQLite dataset`);
  };

  const handleAddDataset = async (payload: {
    name: string;
    scientific: string;
    category: WildlifeCategory;
    node: string;
    confidence: number;
    notes: string;
    autoConfirm: boolean;
  }) => {
    const res = await api.createDetection(payload);
    setDetections((prev) => [res.detection, ...prev]);
    setActiveDetectionId(res.detection.id);
    setMetrics(res.metrics);
    notify(`Added "${res.detection.name}" to encrypted dataset`);
  };

  const handleVerify = async (status: VerificationStatus) => {
    if (!activeDetection) return;
    try {
      const res = await api.verifyDetection(activeDetection.id, status);
      setDetections((prev) => prev.map((d) => (d.id === res.detection.id ? res.detection : d)));
      setMetrics(res.metrics);
      notify(
        status === 'confirmed'
          ? `Verified ${res.detection.name} call`
          : `Flagged ${res.detection.name} as false positive`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Verification update failed', 'err');
    }
  };

  const handleDeleteDetection = async (id: string, name: string) => {
    try {
      const res = await api.deleteDetection(id);
      setDetections((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (activeDetectionId === id) {
          setActiveDetectionId(next[0]?.id || '');
        }
        return next;
      });
      setMetrics(res.metrics);
      notify(`Removed "${name}" from archive`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed', 'err');
    }
  };

  const handleTogglePlayDetectionAudio = (det: DetectionRecord) => {
    if (!det.audioUrl) return;
    if (playingDetId === det.id && detAudioRef.current) {
      detAudioRef.current.pause();
      setPlayingDetId(null);
      return;
    }
    if (!detAudioRef.current) {
      detAudioRef.current = new Audio();
      detAudioRef.current.onended = () => setPlayingDetId(null);
    }
    detAudioRef.current.src = det.audioUrl;
    void detAudioRef.current.play();
    setPlayingDetId(det.id);
  };

  const handleSyncNode = async (id: string) => {
    try {
      const res = await api.syncNode(id);
      setNodes((prev) => prev.map((n) => (n.id === id ? res.node : n)));
      notify(`Synced ${res.node.id} (${res.node.battery}% battery)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Node sync failed', 'err');
    }
  };

  const handleLogin = async (email: string, password: string) => {
    const res = await api.login(email, password);
    setUser(res.user);
    setUserMenuOpen(false);
    notify(`Signed in as ${res.user.name}`);
  };

  const handleRegister = async (name: string, email: string, password: string, role: string) => {
    const res = await api.register(name, email, password, role);
    setUser(res.user);
    setUserMenuOpen(false);
    notify(`Welcome, ${res.user.name}`);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setUserMenuOpen(false);
    notify('Signed out of CWS Bioacoustics');
  };

  const handleResetDemo = async () => {
    try {
      const res = await api.resetDemoData();
      setSettings(res.settings);
      setDetections(res.detections);
      setMetrics(res.metrics);
      setActiveDetectionId(res.detections[0]?.id || '');
      const nodeRes = await api.getNodes();
      setNodes(nodeRes.nodes);
      notify('Reset database dataset & settings to defaults');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reset failed', 'err');
    }
  };

  const BadgeIcon = statusBadge.icon;

  return (
    <div className="flex min-h-screen bg-[#0A0F0D] text-[#F3F4F6]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Sticky Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#22302A] bg-[#0A0F0D]/95 px-4 py-3.5 backdrop-blur-md sm:px-8">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg border border-[#22302A] bg-[#111916] p-2 text-[#9CA3AF] hover:text-[#F3F4F6] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <label className="relative flex w-full max-w-md items-center">
              <span className="sr-only">Search species</span>
              <Search className="pointer-events-none absolute left-4 h-4 w-4 text-[#9CA3AF]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search species, scientific name, or node..."
                className="w-full rounded-full border border-[#22302A] bg-[#111916] py-2 pl-11 pr-4 text-[14px] text-[#F3F4F6] placeholder-[#9CA3AF] transition-colors focus:border-[#34D399] focus:outline-none focus:ring-1 focus:ring-[#34D399]"
              />
            </label>
          </div>

          <div className="relative flex shrink-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() =>
                void updateSettingsPartial(
                  { gpsVisible: !settings.gpsVisible },
                  settings.gpsVisible ? 'GPS coordinates masked' : 'GPS coordinates visible'
                )
              }
              className={`hidden items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors sm:inline-flex ${
                settings.gpsVisible
                  ? 'border-[#34D399] bg-[#142E24] text-[#BEFFDC]'
                  : 'border-[#22302A] bg-[#111916] text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              {settings.gpsVisible ? (
                <Eye className="h-3.5 w-3.5 text-[#34D399]" />
              ) : (
                <Shield className="h-3.5 w-3.5 text-[#34D399]" />
              )}
              <span>{settings.gpsVisible ? 'GPS Visible' : 'GPS Protected'}</span>
            </button>

            <button
              type="button"
              onClick={() => void loadBootstrap()}
              title="Refresh live backend status"
              className="inline-flex items-center gap-2 rounded-full border border-[#22302A] bg-[#111916] px-3.5 py-1.5 text-[12px] font-medium text-[#F3F4F6] hover:border-[#34D399]"
            >
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  apiOnline ? 'bg-[#22C55E] shadow-[0_0_8px_#22C55E]' : 'bg-[#FF5449]'
                }`}
              />
              <span className="hidden sm:inline">{apiOnline ? 'API Online' : 'API Offline'}</span>
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setUserMenuOpen((o) => !o)}
                aria-label="User menu"
                className="inline-flex items-center gap-2 rounded-full border border-[#22302A] bg-[#111916] p-1 pr-2.5 hover:bg-[#192420]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#22302A] bg-[#142E24] text-[12px] font-semibold text-[#BEFFDC]">
                  {user.initials}
                </span>
                <ChevronDown className="h-4 w-4 text-[#9CA3AF]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log In</span>
              </button>
            )}

            {userMenuOpen && user && (
              <div className="absolute right-0 top-12 z-30 flex w-64 flex-col gap-1 rounded-xl border border-[#22302A] bg-[#111916] p-2 shadow-2xl">
                <div className="border-b border-[#22302A] px-3 py-2">
                  <p className="text-[14px] font-semibold text-[#F3F4F6]">{user.name}</p>
                  <p className="text-[12px] text-[#9CA3AF]">{user.role} • {user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('Settings');
                    setUserMenuOpen(false);
                  }}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-[#F3F4F6] hover:bg-[#192420]"
                >
                  <Settings className="h-4 w-4 text-[#34D399]" />
                  <span>Station &amp; API Keys</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] text-[#FF5449] hover:bg-[#192420]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Log Out</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Container */}
        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8">
          {loadingInitial && detections.length === 0 ? (
            <div className="flex min-h-[360px] items-center justify-center rounded-2xl border border-[#22302A] bg-[#111916] text-[#9CA3AF]">
              <RefreshCw className="mr-2.5 h-5 w-5 animate-spin text-[#34D399]" />
              <span>Connecting to CWS Bioacoustics SQLite backend...</span>
            </div>
          ) : (
            <>
              {/* HOME TAB */}
              {activeTab === 'Home' && (
                <>
                  {/* Hero Banner */}
                  <section className="relative flex min-h-[214px] items-center overflow-hidden rounded-2xl border border-[#22302A] bg-gradient-to-r from-[#0F241B] to-[#132A20]">
                    <div className="pointer-events-none absolute inset-y-0 right-0 w-3/5">
                      <img
                        src="/images/hero-kingfisher.jpg"
                        alt="Common Kingfisher perched on a forest branch"
                        className="h-full w-full object-cover object-center"
                      />
                      <div className="absolute inset-0 bg-gradient-to-r from-[#0F241B] via-[#0F241B]/80 to-transparent" />
                    </div>
                    <div className="relative z-10 flex max-w-xl flex-col gap-2.5 p-8">
                      <span className="inline-flex self-start items-center rounded-full border border-[#22302A] bg-[#142E24] px-3.5 py-1 text-[12px] font-medium text-[#34D399]">
                        CWS Bioacoustics • Full-Stack v1.0
                      </span>
                      <h1 className="font-[var(--font-display)] text-[32px] leading-tight font-bold tracking-tight text-[#F3F4F6] sm:text-[36px]">
                        Identifying Species by Sound
                      </h1>
                      <p className="text-[15px] font-semibold tracking-wide text-[#34D399]">
                        Listen &nbsp;•&nbsp; Analyse &nbsp;•&nbsp; Conserve
                      </p>
                      <p className="text-[14px] text-[#9CA3AF]">
                        AI-powered bird &amp; wildlife acoustic identification backed by SQLite, AES-256-GCM storage, a trained 14-D spectral classifier, and scoped API keys.
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveTab('Reviewer')}
                          className="inline-flex items-center gap-2 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
                        >
                          <Headphones className="h-3.5 w-3.5" />
                          <span>Open Reviewer Clip Viewer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('Analyse')}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/40 bg-[#142E24]/80 px-4 py-1.5 text-[12.5px] font-medium text-[#BEFFDC] hover:border-[#34D399]"
                        >
                          <span>Inspect Trained AI Model</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Capture Audio */}
                  <CaptureAudioCard
                    sampleRate={settings.sampleRate}
                    autoEncrypt={settings.autoSaveRecordings}
                    speciesList={speciesList}
                    selectedNode={selectedNodeId}
                    onAnalyzeAudio={handleAnalyzeAudio}
                    onSaveClip={handleSaveClip}
                    onNotify={notify}
                  />

                  {/* Analysis Results */}
                  {activeDetection && (
                    <section className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                      <header className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <BarChart2 className="h-5 w-5 text-[#34D399]" />
                          <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                            Analysis Results
                          </h2>
                          {activeDetection.audioEncrypted && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#192420] px-2.5 py-0.5 text-[11px] text-[#34D399]">
                              <Lock className="h-3 w-3" /> AES-256
                            </span>
                          )}
                        </div>
                        <span
                          role="status"
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[12px] font-medium tabular-nums ${statusBadge.cls}`}
                        >
                          <BadgeIcon className="h-4 w-4" />
                          <span>{statusBadge.label}</span>
                        </span>
                      </header>

                      <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
                        <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-[#22302A] bg-[#070B12] p-4 lg:col-span-8">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[12px] font-medium text-[#9CA3AF]">
                              Mel-Spectrogram (0–8 kHz)
                            </span>
                            <span className="font-mono text-[12px] tabular-nums text-[#34D399]">
                              {specReadout}
                            </span>
                          </div>
                          <div className="flex items-stretch gap-2">
                            <div className="flex shrink-0 flex-col justify-between py-1 text-right font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                              <span>8k</span>
                              <span>6k</span>
                              <span>4k</span>
                              <span>2k</span>
                              <span>0</span>
                            </div>
                            <div className="relative flex-1 overflow-hidden rounded-lg border border-[#22302A]/70 bg-[#070B12]">
                              <SpectrogramCanvas
                                bursts={activeDetection.bursts}
                                audioUrl={activeDetection.audioUrl}
                                peakFreqKhz={activeDetection.peakFreqKhz}
                                peakTimeSec={activeDetection.peakTimeSec}
                                onHoverReadout={setSpecReadout}
                              />
                            </div>
                          </div>
                          <div className="flex justify-between pl-7 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                            {['0s', '1s', '2s', '3s', '4s', '5s'].map((t) => (
                              <span key={t}>{t}</span>
                            ))}
                          </div>
                        </div>

                        <article className="flex flex-col justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4 lg:col-span-4">
                          <div className="flex flex-col gap-3">
                            <div className="relative h-40 w-full overflow-hidden rounded-lg border border-[#22302A] bg-[#0A0F0D]">
                              <img
                                src={activeDetection.image}
                                alt={activeDetection.name}
                                className="h-full w-full object-cover"
                              />
                              {activeDetection.hasAudio && (
                                <button
                                  type="button"
                                  onClick={() => handleTogglePlayDetectionAudio(activeDetection)}
                                  className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#34D399] px-3 py-1 text-[11.5px] font-semibold text-[#0A0F0D] shadow-lg hover:bg-[#22C55E]"
                                >
                                  {playingDetId === activeDetection.id ? (
                                    <>
                                      <Pause className="h-3.5 w-3.5" /> Pause
                                    </>
                                  ) : (
                                    <>
                                      <Play className="h-3.5 w-3.5" /> Play Clip
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <h3 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                                {activeDetection.name}
                              </h3>
                              <p className="text-[13px] italic text-[#9CA3AF]">
                                {activeDetection.scientific} • {activeDetection.category}
                              </p>
                              <p className="mt-1 text-[12.5px] text-[#9CA3AF]">{activeDetection.notes}</p>
                            </div>
                          </div>

                          <footer className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => void handleVerify('confirmed')}
                              className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
                                activeDetection.status === 'confirmed'
                                  ? 'bg-[#34D399] text-[#0A0F0D]'
                                  : 'border border-[#22302A] bg-[#111916] text-[#F3F4F6] hover:border-[#34D399]'
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Confirm Call</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleVerify('false-positive')}
                              className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-[12px] font-semibold transition-colors ${
                                activeDetection.status === 'false-positive'
                                  ? 'bg-[#FF5449] text-[#0A0F0D]'
                                  : 'border border-[#22302A] bg-[#111916] text-[#9CA3AF] hover:border-[#FF5449] hover:text-[#F3F4F6]'
                              }`}
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>False Positive</span>
                            </button>
                          </footer>
                        </article>
                      </div>
                    </section>
                  )}

                  {/* KPI Row */}
                  <section aria-label="Key Performance Metrics" className="grid grid-cols-1 gap-6 md:grid-cols-3">
                    <div className="flex items-center gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#22302A] bg-[#142E24] text-[#34D399]">
                        <AudioWaveform className="h-5 w-5" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#F3F4F6]">
                            {(metrics?.prAuc ?? 0.92).toFixed(2)} PR-AUC
                          </span>
                          <span className="text-[12px] font-medium tabular-nums text-[#22C55E]">
                            {(metrics?.prAucDeltaPct ?? 1.2) >= 0 ? '+' : ''}
                            {metrics?.prAucDeltaPct ?? 1.2}%
                          </span>
                        </div>
                        <span className="text-[13px] text-[#9CA3AF]">Model Precision-Recall (Live)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#22302A] bg-[#142E24] text-[#34D399]">
                        <Bird className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#F3F4F6]">
                          {(metrics?.validatedCalls ?? 1248).toLocaleString()}
                        </span>
                        <span className="text-[13px] text-[#9CA3AF]">Validated Species Calls</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#22302A] bg-[#142E24] text-[#34D399]">
                        <Database className="h-5 w-5" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#F3F4F6]">
                          {metrics?.archiveSizeLabel ?? '12 GB'}
                        </span>
                        <span className="text-[13px] text-[#9CA3AF]">
                          Local Encrypted Archive ({metrics?.encryptedClips ?? 0} live clips)
                        </span>
                      </div>
                    </div>
                  </section>

                  {/* Bottom Split: Field Deployment + Recent Detections */}
                  <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
                    <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                      <header className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <MapPin className="h-5 w-5 text-[#34D399]" />
                          <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                            Field Deployment
                          </h2>
                        </div>
                        <span className="font-mono text-[12px] text-[#34D399]">
                          {selectedNode?.id ?? 'Node #04'}
                        </span>
                      </header>

                      <div className="grid flex-1 grid-cols-1 items-center gap-4 sm:grid-cols-12">
                        <div className="h-52 overflow-hidden rounded-xl border border-[#22302A] bg-[#0A0F0D] sm:col-span-4">
                          <img
                            src="/images/field-recorder.jpg"
                            alt="CWS field acoustic recorder strapped to tree trunk"
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex h-full flex-col justify-between gap-4 py-1 sm:col-span-8">
                          <div className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-2">
                                <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
                                <span className="text-[15px] font-semibold text-[#F3F4F6]">
                                  Recorder {selectedNode?.status ?? 'Connected'}
                                </span>
                              </span>
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#142E24] px-2.5 py-1 text-[12px] font-medium tabular-nums text-[#BEFFDC]">
                                <BatteryCharging className="h-3.5 w-3.5 text-[#34D399]" />
                                {selectedNode?.battery ?? 87}%
                              </span>
                            </div>

                            <dl className="flex flex-col gap-1.5 text-[13px]">
                              <div className="flex justify-between gap-2">
                                <dt className="text-[#9CA3AF]">Location:</dt>
                                <dd className="text-[#F3F4F6]">
                                  {selectedNode?.location ?? 'Bannerghatta Forest Zone'}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-[#9CA3AF]">Coordinates:</dt>
                                <dd className="font-mono text-[12px] tabular-nums text-[#F3F4F6]">
                                  {selectedNode?.coordinates ?? '••.••° N, ••.••° E'}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt className="text-[#9CA3AF]">Last Sync:</dt>
                                <dd className="tabular-nums text-[#F3F4F6]">
                                  {formatRelativeTime(selectedNode?.lastSyncAt ?? null)}
                                </dd>
                              </div>
                            </dl>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => setMapModalOpen(true)}
                              className="inline-flex items-center gap-2 rounded-full border border-[#22302A] bg-[#192420] px-4 py-2 text-[13px] font-medium text-[#F3F4F6] hover:border-[#34D399] hover:bg-[#142E24]"
                            >
                              <span>View Map</span>
                              <ArrowRight className="h-4 w-4 text-[#34D399]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => selectedNode && void handleSyncNode(selectedNode.id)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#22302A] bg-[#111916] px-3.5 py-2 text-[12.5px] font-medium text-[#9CA3AF] hover:border-[#34D399] hover:text-[#F3F4F6]"
                            >
                              <RefreshCw className="h-3.5 w-3.5 text-[#34D399]" />
                              <span>Sync Now</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>

                    <article className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                      <header className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Clock className="h-5 w-5 text-[#34D399]" />
                          <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                            Recent Detections
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => (searchQuery ? setSearchQuery('') : setActiveTab('Dataset'))}
                          className="inline-flex items-center gap-1 text-[12px] font-medium text-[#34D399] hover:underline"
                        >
                          <span>{searchQuery ? 'Reset Filter' : 'See All'}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </header>

                      <ul className="flex flex-1 flex-col justify-center gap-2.5">
                        {filteredRecent.length === 0 ? (
                          <li className="rounded-xl border border-[#22302A] p-4 text-center text-[13px] text-[#9CA3AF]">
                            No species match "{searchQuery}"
                          </li>
                        ) : (
                          filteredRecent.map((item) => {
                            const selected = item.id === activeDetection?.id;
                            return (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() => setActiveDetectionId(item.id)}
                                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                                    selected
                                      ? 'border-[#34D399] bg-[#142E24]'
                                      : 'border-[#22302A] bg-[#192420] hover:border-[#34D399]/60'
                                  }`}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    <img
                                      src={item.image}
                                      alt={item.name}
                                      className="h-12 w-12 shrink-0 rounded-lg border border-[#22302A] object-cover"
                                    />
                                    <div className="flex min-w-0 flex-col">
                                      <span className="truncate text-[14.5px] font-semibold tabular-nums text-[#F3F4F6]">
                                        {item.name} ({item.confidence.toFixed(1)}%)
                                      </span>
                                      <span className="truncate text-[12.5px] text-[#9CA3AF]">
                                        {formatRelativeTime(item.createdAt)} • {item.scientific}
                                      </span>
                                    </div>
                                  </div>
                                  <ChevronRight
                                    className={`h-4 w-4 shrink-0 ${
                                      selected ? 'text-[#34D399]' : 'text-[#9CA3AF]'
                                    }`}
                                  />
                                </button>
                              </li>
                            );
                          })
                        )}
                      </ul>
                    </article>
                  </section>
                </>
              )}

              {/* REVIEWER CLIP VIEWER TAB */}
              {activeTab === 'Reviewer' && (
                <ReviewerClipViewer onNotify={notify} />
              )}

              {/* RECORD TAB */}
              {activeTab === 'Record' && (
                <CaptureAudioCard
                  title="Field Capture Studio"
                  subtitle="Record live microphone wildlife audio or upload WAV/MP3/WebM files directly to the AES-256-GCM encrypted SQLite backend"
                  sampleRate={settings.sampleRate}
                  autoEncrypt={settings.autoSaveRecordings}
                  speciesList={speciesList}
                  selectedNode={selectedNodeId}
                  compact={false}
                  onAnalyzeAudio={handleAnalyzeAudio}
                  onSaveClip={handleSaveClip}
                  onOpenAnalyse={() => setActiveTab('Analyse')}
                  onNotify={notify}
                />
              )}

              {/* ANALYSE TAB */}
              {activeTab === 'Analyse' && activeDetection && (
                <>
                <section className="flex flex-col gap-5 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                  <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <AudioWaveform className="h-5 w-5 text-[#34D399]" />
                      <div>
                        <h1 className="font-[var(--font-display)] text-[22px] font-bold text-[#F3F4F6]">
                          Acoustic Spectrogram Workbench
                        </h1>
                        <p className="text-[13px] text-[#9CA3AF]">
                          Match threshold set to {settings.confidenceThreshold}% in Settings • Select any recording to evaluate match
                        </p>
                      </div>
                    </div>
                    <span
                      role="status"
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-[12px] font-medium tabular-nums ${statusBadge.cls}`}
                    >
                      <BadgeIcon className="h-4 w-4" />
                      <span>{statusBadge.label}</span>
                    </span>
                  </header>

                  <div className="flex flex-wrap gap-2">
                    {detections.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        onClick={() => setActiveDetectionId(sp.id)}
                        className={`rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-colors ${
                          sp.id === activeDetection.id
                            ? 'border-[#34D399] bg-[#34D399] text-[#0A0F0D]'
                            : 'border-[#22302A] bg-[#192420] text-[#F3F4F6] hover:border-[#34D399]'
                        }`}
                      >
                        {sp.name} ({sp.confidence.toFixed(1)}%)
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <div className="flex flex-col gap-3 rounded-xl border border-[#22302A] bg-[#070B12] p-4 lg:col-span-8">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-[#9CA3AF]">
                          Mel-Spectrogram (0–8 kHz)
                        </span>
                        <span className="font-mono text-[12px] tabular-nums text-[#34D399]">
                          {specReadout}
                        </span>
                      </div>
                      <div className="flex items-stretch gap-2">
                        <div className="flex flex-col justify-between py-1 text-right font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                          {['8k', '6k', '4k', '2k', '0'].map((f) => (
                            <span key={f}>{f}</span>
                          ))}
                        </div>
                        <div className="flex-1 overflow-hidden rounded-lg border border-[#22302A]/70">
                          <SpectrogramCanvas
                            bursts={activeDetection.bursts}
                            audioUrl={activeDetection.audioUrl}
                            peakFreqKhz={activeDetection.peakFreqKhz}
                            peakTimeSec={activeDetection.peakTimeSec}
                            onHoverReadout={setSpecReadout}
                          />
                        </div>
                      </div>
                      <div className="flex justify-between pl-7 font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                        {['0s', '1s', '2s', '3s', '4s', '5s'].map((t) => (
                          <span key={t}>{t}</span>
                        ))}
                      </div>

                      {lastCandidates.length > 0 && (
                        <div className="mt-2 border-t border-[#22302A] pt-3">
                          <div className="mb-2 flex items-center justify-between text-[11.5px] text-[#9CA3AF]">
                            <span>Top Spectral Match Candidates</span>
                            <span className="font-mono text-[#34D399]">
                              {lastTelemetry?.modelVersion}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {lastCandidates.map((c) => (
                              <div
                                key={c.speciesId}
                                className="rounded-lg border border-[#22302A] bg-[#111916] px-3 py-2"
                              >
                                <div className="flex items-center justify-between text-[12px]">
                                  <span className="font-medium text-[#F3F4F6]">{c.name}</span>
                                  <span className="font-mono text-[#34D399]">{c.confidence}%</span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#192420]">
                                  <div
                                    className="h-full rounded-full bg-[#34D399]"
                                    style={{ width: `${c.confidence}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <article className="flex flex-col justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4 lg:col-span-4">
                      <div className="flex flex-col gap-3">
                        <img
                          src={activeDetection.image}
                          alt={activeDetection.name}
                          className="h-44 w-full rounded-lg border border-[#22302A] object-cover"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                            {activeDetection.name}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                              isMatched
                                ? 'bg-[#142E24] text-[#BEFFDC]'
                                : 'border border-[#FF5449] bg-[#111916] text-[#FF5449]'
                            }`}
                          >
                            {isMatched ? 'Matched' : 'Unmatched'}
                          </span>
                        </div>
                        <p className="text-[13px] italic text-[#9CA3AF]">
                          {activeDetection.scientific} • {activeDetection.category} •{' '}
                          {activeDetection.conservation}
                        </p>
                        <p className="text-[13px] text-[#9CA3AF]">{activeDetection.notes}</p>
                        {activeDetection.verifiedBy && (
                          <p className="text-[11.5px] text-[#34D399]">
                            Verified by {activeDetection.verifiedBy}
                          </p>
                        )}
                      </div>
                      <footer className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => void handleVerify('confirmed')}
                          className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-[12px] font-semibold ${
                            activeDetection.status === 'confirmed'
                              ? 'bg-[#34D399] text-[#0A0F0D]'
                              : 'border border-[#22302A] bg-[#111916] text-[#F3F4F6] hover:border-[#34D399]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Confirm Call</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleVerify('false-positive')}
                          className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-2 text-[12px] font-semibold ${
                            activeDetection.status === 'false-positive'
                              ? 'bg-[#FF5449] text-[#0A0F0D]'
                              : 'border border-[#22302A] bg-[#111916] text-[#9CA3AF] hover:border-[#FF5449]'
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>False Positive</span>
                        </button>
                      </footer>
                    </article>
                  </div>
                </section>
                <div className="mt-6">
                  <AiModelPanel onNotify={notify} />
                </div>
                </>
              )}

              {/* DATASET TAB */}
              {activeTab === 'Dataset' && (
                <section className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                  <header className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <Database className="h-5 w-5 text-[#34D399]" />
                      <div>
                        <h1 className="font-[var(--font-display)] text-[22px] font-bold text-[#F3F4F6]">
                          Local Encrypted Audio Archive
                        </h1>
                        <p className="text-[13px] text-[#9CA3AF]">
                          {filteredDataset.length} recordings stored in SQLite • Live play, inspect, or add entries
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(['All', 'Bird', 'Animal'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setDatasetCategoryFilter(cat)}
                          className={`rounded-full border px-3 py-1 text-[12px] font-medium ${
                            datasetCategoryFilter === cat
                              ? 'border-[#34D399] bg-[#142E24] text-[#BEFFDC]'
                              : 'border-[#22302A] bg-[#192420] text-[#9CA3AF]'
                          }`}
                        >
                          {cat === 'All' ? 'All' : `${cat}s`}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setAddModalOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
                      >
                        <Plus className="h-4 w-4" />
                        <span>Add Dataset</span>
                      </button>
                    </div>
                  </header>

                  <div className="overflow-x-auto rounded-xl border border-[#22302A]">
                    <table className="w-full border-collapse text-left">
                      <thead className="border-b border-[#22302A] bg-[#192420] text-[12px] font-medium text-[#9CA3AF]">
                        <tr>
                          <th className="px-4 py-3">Species</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Node</th>
                          <th className="px-4 py-3">Confidence</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#22302A] text-[13px]">
                        {filteredDataset.map((row) => (
                          <tr key={row.id} className="hover:bg-[#192420]/50">
                            <td className="px-4 py-2.5">
                              <div className="flex items-center gap-3">
                                <img
                                  src={row.image}
                                  alt={row.name}
                                  className="h-9 w-9 rounded-lg border border-[#22302A] object-cover"
                                />
                                <div>
                                  <p className="font-semibold text-[#F3F4F6]">{row.name}</p>
                                  <p className="text-[12px] italic text-[#9CA3AF]">
                                    {row.scientific}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 text-[#9CA3AF]">{row.category}</td>
                            <td className="px-4 py-2.5 font-mono text-[12px] text-[#9CA3AF]">
                              {row.node}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[12px] tabular-nums text-[#34D399]">
                              {row.confidence.toFixed(1)}%
                            </td>
                            <td className="px-4 py-2.5">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-medium ${
                                  row.status === 'confirmed'
                                    ? 'bg-[#142E24] text-[#BEFFDC]'
                                    : row.status === 'false-positive'
                                      ? 'bg-[#192420] text-[#FF5449]'
                                      : 'bg-[#192420] text-[#9CA3AF]'
                                }`}
                              >
                                {row.status === 'confirmed'
                                  ? 'Confirmed'
                                  : row.status === 'false-positive'
                                    ? 'False Positive'
                                    : 'Pending'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {row.hasAudio && (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePlayDetectionAudio(row)}
                                    title="Play decrypted audio"
                                    className="rounded-full border border-[#22302A] bg-[#192420] p-1.5 text-[#34D399] hover:border-[#34D399]"
                                  >
                                    {playingDetId === row.id ? (
                                      <Pause className="h-3.5 w-3.5" />
                                    ) : (
                                      <Play className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveDetectionId(row.id);
                                    setActiveTab('Analyse');
                                  }}
                                  className="rounded-full border border-[#22302A] bg-[#192420] px-3 py-1 text-[12px] font-medium text-[#F3F4F6] hover:border-[#34D399]"
                                >
                                  Inspect
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteDetection(row.id, row.name)}
                                  title="Delete entry"
                                  className="rounded-full border border-[#22302A] bg-[#192420] p-1.5 text-[#9CA3AF] hover:border-[#FF5449] hover:text-[#FF5449]"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {/* REPORTS TAB */}
              {activeTab === 'Reports' && (
                <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <article className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                    <header className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-[#34D399]" />
                        <h1 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                          Birds &amp; Animals Reports
                        </h1>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(['All', 'Bird', 'Animal'] as const).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setReportFilter(cat)}
                            className={`rounded-full border px-3 py-1 text-[12px] font-medium ${
                              reportFilter === cat
                                ? 'border-[#34D399] bg-[#34D399] text-[#0A0F0D]'
                                : 'border-[#22302A] bg-[#192420] text-[#9CA3AF]'
                            }`}
                          >
                            {cat === 'All' ? 'All Wildlife' : `${cat}s`}
                          </button>
                        ))}
                      </div>
                    </header>

                    <div className="flex flex-col gap-3">
                      {detections
                        .filter((d) => reportFilter === 'All' || d.category === reportFilter)
                        .map((sp) => (
                          <div key={sp.id} className="flex flex-col gap-1">
                            <div className="flex justify-between text-[13px]">
                              <span className="text-[#F3F4F6]">
                                {sp.name} ({sp.category} • {sp.conservation})
                              </span>
                              <span className="font-mono tabular-nums text-[#34D399]">
                                {sp.confidence.toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#192420]">
                              <div
                                className="h-full rounded-full bg-[#34D399]"
                                style={{ width: `${sp.confidence}%` }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2 border-t border-[#22302A] pt-4">
                      <a
                        href={`/api/reports/export?format=csv&category=${reportFilter}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export CSV</span>
                      </a>
                      <a
                        href={`/api/reports/export?format=json&category=${reportFilter}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#22302A] bg-[#192420] px-4 py-1.5 text-[12.5px] font-medium text-[#F3F4F6] hover:border-[#34D399]"
                      >
                        <Download className="h-3.5 w-3.5 text-[#34D399]" />
                        <span>Export JSON</span>
                      </a>
                    </div>
                  </article>

                  <article className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                    <header className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <MapPin className="h-5 w-5 text-[#34D399]" />
                        <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                          Field Deployment Transect
                        </h2>
                      </div>
                      <span className="font-mono text-[12px] text-[#9CA3AF]">
                        {selectedNode?.coordinates ?? '••.••° N, ••.••° E'}
                      </span>
                    </header>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {nodes.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setSelectedNodeId(n.id);
                            setMapModalOpen(true);
                          }}
                          className="flex items-center justify-between rounded-xl border border-[#22302A] bg-[#070B12] p-3.5 text-left hover:border-[#34D399]"
                        >
                          <div>
                            <p className="font-mono text-[12px] font-semibold text-[#34D399]">
                              {n.id}
                            </p>
                            <p className="text-[13px] font-medium text-[#F3F4F6]">{n.zone}</p>
                            <p className="text-[11.5px] text-[#9CA3AF]">
                              {n.recordingsToday} clips • {n.status}
                            </p>
                          </div>
                          <span className="font-mono text-[13px] tabular-nums text-[#BEFFDC]">
                            {n.battery}%
                          </span>
                        </button>
                      ))}
                    </div>

                    {metrics && (
                      <div className="rounded-xl border border-[#22302A] bg-[#070B12] p-4">
                        <p className="mb-3 text-[12px] font-medium text-[#9CA3AF]">
                          Weekly Detection Activity (Birds vs Animals)
                        </p>
                        <div className="grid h-32 grid-cols-6 items-end gap-2">
                          {metrics.weeklyTrend.map((d) => {
                            const max = 270;
                            const totalPct = Math.min(100, Math.round(((d.birds + d.animals) / max) * 100));
                            return (
                              <div key={d.day} className="flex h-full flex-col items-center justify-end gap-1">
                                <div className="flex w-full flex-col justify-end overflow-hidden rounded-t-md bg-[#192420]" style={{ height: `${totalPct}%` }}>
                                  <div className="w-full bg-[#34D399]" style={{ height: `${Math.round((d.birds / (d.birds + d.animals)) * 100)}%` }} />
                                  <div className="w-full bg-[#F59E0B]/85" style={{ height: `${Math.round((d.animals / (d.birds + d.animals)) * 100)}%` }} />
                                </div>
                                <span className="font-mono text-[10.5px] text-[#9CA3AF]">{d.day}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                </section>
              )}

              {/* SETTINGS & API KEYS TAB */}
              {activeTab === 'Settings' && (
                <div className="flex flex-col gap-6">
                  <section className="flex max-w-4xl flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                    <header className="flex items-center gap-2.5">
                      <Settings className="h-5 w-5 text-[#34D399]" />
                      <div>
                        <h1 className="font-[var(--font-display)] text-[22px] font-bold text-[#F3F4F6]">
                          Station &amp; Prototype Settings
                        </h1>
                        <p className="text-[13px] text-[#9CA3AF]">
                          Persisted directly in SQLite via <code className="font-mono text-[#34D399]">PUT /api/settings</code>
                        </p>
                      </div>
                    </header>

                    <div className="flex items-center justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4">
                      <div>
                        <p className="text-[15px] font-semibold text-[#F3F4F6]">
                          GPS Coordinate Masking
                        </p>
                        <p className="text-[13px] text-[#9CA3AF]">
                          Hide exact Bannerghatta Forest coordinates to prevent poaching
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettingsPartial(
                            { gpsVisible: !settings.gpsVisible },
                            settings.gpsVisible ? 'GPS masked' : 'GPS unmasked'
                          )
                        }
                        className={`shrink-0 rounded-full px-4 py-1.5 text-[12px] font-semibold ${
                          settings.gpsVisible
                            ? 'bg-[#34D399] text-[#0A0F0D]'
                            : 'border border-[#22302A] bg-[#142E24] text-[#BEFFDC]'
                        }`}
                      >
                        {settings.gpsVisible ? 'GPS Visible' : 'GPS Protected'}
                      </button>
                    </div>

                    <div className="flex flex-col gap-2 rounded-xl border border-[#22302A] bg-[#192420] p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[15px] font-semibold text-[#F3F4F6]">
                            AI Species Match Threshold
                          </p>
                          <p className="text-[13px] text-[#9CA3AF]">
                            Calls below this score are flagged as Unmatched in Analyse
                          </p>
                        </div>
                        <span className="font-mono text-[16px] font-semibold tabular-nums text-[#34D399]">
                          {settings.confidenceThreshold}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={95}
                        value={settings.confidenceThreshold}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setSettings((s) => ({ ...s, confidenceThreshold: val }));
                        }}
                        onMouseUp={() =>
                          void updateSettingsPartial({
                            confidenceThreshold: settings.confidenceThreshold,
                          })
                        }
                        onTouchEnd={() =>
                          void updateSettingsPartial({
                            confidenceThreshold: settings.confidenceThreshold,
                          })
                        }
                        className="w-full cursor-pointer accent-[#34D399]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4">
                      <div>
                        <p className="text-[15px] font-semibold text-[#F3F4F6]">
                          Acoustic Capture Format
                        </p>
                        <p className="text-[13px] text-[#9CA3AF]">
                          Sample rate &amp; bit depth for Field Capture Studio
                        </p>
                      </div>
                      <select
                        value={settings.sampleRate}
                        onChange={(e) =>
                          void updateSettingsPartial({ sampleRate: e.target.value }, 'Capture format saved')
                        }
                        className="rounded-full border border-[#22302A] bg-[#111916] px-4 py-1.5 text-[12.5px] font-medium text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
                      >
                        <option value="48 kHz • 24-bit">48 kHz • 24-bit WAV</option>
                        <option value="44.1 kHz • 16-bit">44.1 kHz • 16-bit WAV</option>
                        <option value="96 kHz • Ultrasonic">96 kHz • Ultrasonic</option>
                      </select>
                    </div>

                    <div className="flex items-center justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4">
                      <div>
                        <p className="text-[15px] font-semibold text-[#F3F4F6]">
                          Auto-Encrypt to Local Archive
                        </p>
                        <p className="text-[13px] text-[#9CA3AF]">
                          Real AES-256-GCM encryption on disk for uploaded &amp; recorded wildlife calls
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void updateSettingsPartial(
                            { autoSaveRecordings: !settings.autoSaveRecordings },
                            'Encryption setting updated'
                          )
                        }
                        className={`shrink-0 rounded-full px-4 py-1.5 text-[12px] font-semibold ${
                          settings.autoSaveRecordings
                            ? 'bg-[#34D399] text-[#0A0F0D]'
                            : 'border border-[#22302A] bg-[#111916] text-[#9CA3AF]'
                        }`}
                      >
                        {settings.autoSaveRecordings ? 'Enabled' : 'Manual'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void handleResetDemo()}
                        className="rounded-full border border-[#22302A] bg-[#192420] px-4 py-1.5 text-[12.5px] font-medium text-[#9CA3AF] hover:border-[#34D399] hover:text-[#F3F4F6]"
                      >
                        Reset Demo Data
                      </button>
                      {user ? (
                        <button
                          type="button"
                          onClick={() => void handleLogout()}
                          className="rounded-full border border-[#FF5449] bg-[#192420] px-4 py-1.5 text-[12.5px] font-medium text-[#FF5449]"
                        >
                          Log Out ({user.initials})
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAuthModalOpen(true)}
                          className="rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D]"
                        >
                          Sign In to Profile
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Developer API Keys Management */}
                  <div className="max-w-4xl">
                    <ApiKeysPanel
                      user={user}
                      onOpenLogin={() => setAuthModalOpen(true)}
                      onNotify={notify}
                      onMetricsChanged={() => void refreshMetrics()}
                    />
                  </div>
                </div>
              )}
            </>
          )}
        </main>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#22302A] px-8 py-4 text-[#9CA3AF]">
          <div className="flex flex-1 items-center justify-center gap-2">
            <Sprout className="h-4 w-4 text-[#34D399]" />
            <span className="text-[13px]">Conserving Biodiversity Through Technology</span>
          </div>
          <span className="text-[12px] font-medium">CWS &nbsp;•&nbsp; Sparkshift</span>
        </footer>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full border px-4 py-2.5 text-[12.5px] font-medium shadow-2xl ${
            toast.tone === 'err'
              ? 'border-[#FF5449] bg-[#192420] text-[#FF5449]'
              : 'border-[#34D399] bg-[#142E24] text-[#BEFFDC]'
          }`}
        >
          {toast.tone === 'err' ? (
            <XCircle className="h-4 w-4" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#34D399]" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Modals */}
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />

      <AddDatasetModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onSubmit={handleAddDataset}
      />

      <FieldMapModal
        open={mapModalOpen}
        nodes={nodes}
        selectedNodeId={selectedNodeId}
        gpsVisible={settings.gpsVisible}
        onSelectNode={setSelectedNodeId}
        onSyncNode={handleSyncNode}
        onClose={() => setMapModalOpen(false)}
      />
    </div>
  );
}

export default App;
