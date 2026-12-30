import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Square,
  FolderOpen,
  Play,
  Pause,
  Save,
  ChevronDown,
  Sparkles,
  Loader2,
  Lock,
} from 'lucide-react';
import { blobToBase64, extractClientAudioFeatures } from '../api/client';
import type { SpeciesRecord, WildlifeCategory } from '../types';

const BASE_BARS = [18, 28, 42, 24, 52, 36, 58, 30, 46, 22, 38, 50, 26, 40, 20, 32, 16];

interface RecordedClipState {
  durationLabel: string;
  durationSec: number;
  source: string;
  blob: Blob | null;
  url: string | null;
  mimeType: string;
}

interface CaptureAudioCardProps {
  title?: string;
  subtitle?: string;
  sampleRate: string;
  autoEncrypt: boolean;
  speciesList: SpeciesRecord[];
  selectedNode: string;
  compact?: boolean;
  onAnalyzeAudio: (payload: {
    filename: string;
    source: string;
    node: string;
    audioBase64?: string;
    mimeType?: string;
    features?: { peakFreqKhz: number; peakTimeSec: number; peakDb: number; durationSec: number } | null;
    preferredSpeciesId?: string;
  }) => Promise<void>;
  onSaveClip: (payload: {
    name: string;
    category: WildlifeCategory;
    node: string;
    source: string;
    audioBase64?: string;
    audioMime?: string;
    peakFreqKhz?: number;
    peakTimeSec?: number;
    peakDb?: number;
  }) => Promise<void>;
  onOpenAnalyse?: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const CaptureAudioCard: React.FC<CaptureAudioCardProps> = ({
  title = 'Capture Audio',
  subtitle,
  sampleRate,
  autoEncrypt,
  speciesList,
  selectedNode,
  compact = true,
  onAnalyzeAudio,
  onSaveClip,
  onOpenAnalyse,
  onNotify,
}) => {
  const [audioSource, setAudioSource] = useState('Microphone');
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [eqBars, setEqBars] = useState<number[]>(BASE_BARS);
  const [usingRealMic, setUsingRealMic] = useState(false);

  const [recordedClip, setRecordedClip] = useState<RecordedClipState | null>(null);
  const [saveName, setSaveName] = useState('');
  const [saveCategory, setSaveCategory] = useState<WildlifeCategory>('Bird');
  const [isSaving, setIsSaving] = useState(false);

  const [uploadedPreview, setUploadedPreview] = useState<{ name: string; url: string } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);

  const stopHardware = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  };

  useEffect(() => {
    return () => {
      stopHardware();
      if (uploadedPreview?.url) URL.revokeObjectURL(uploadedPreview.url);
    };
  }, []);

  const finalizeRecording = async (blob: Blob | null, durSec: number, mimeType: string) => {
    const safeSec = Math.max(1, durSec);
    const secStr = safeSec < 10 ? `0${safeSec}` : `${safeSec}`;
    const url = blob ? URL.createObjectURL(blob) : null;
    setRecordedClip({
      durationLabel: `00:${secStr}`,
      durationSec: safeSec,
      source: audioSource,
      blob,
      url,
      mimeType,
    });
    setSaveName(`Field Call — ${audioSource}`);
    setIsProcessing(true);
    try {
      const features = blob ? await extractClientAudioFeatures(blob) : null;
      const audioBase64 = blob && blob.size < 8 * 1024 * 1024 ? await blobToBase64(blob) : undefined;
      await onAnalyzeAudio({
        filename: `recording-${Date.now()}.${mimeType.includes('webm') ? 'webm' : 'wav'}`,
        source: audioSource,
        node: selectedNode,
        audioBase64,
        mimeType,
        features,
      });
      onNotify(`Captured 00:${secStr} clip & analyzed on backend`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to analyze recording', 'err');
    } finally {
      setIsProcessing(false);
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      const dur = secondsRef.current || 3;
      setIsRecording(false);
      setEqBars(BASE_BARS);

      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        const mime = rec.mimeType || 'audio/webm';
        rec.onstop = () => {
          const blob = chunksRef.current.length ? new Blob(chunksRef.current, { type: mime }) : null;
          chunksRef.current = [];
          void finalizeRecording(blob, dur, mime);
        };
        stopHardware();
      } else {
        stopHardware();
        void finalizeRecording(null, dur, 'audio/wav');
      }
      return;
    }

    setRecordedClip(null);
    setRecordSeconds(0);
    secondsRef.current = 0;
    setIsRecording(true);
    chunksRef.current = [];

    let liveMic = false;
    if (audioSource === 'Microphone' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          analyserRef.current = analyser;
        }
        if (typeof MediaRecorder !== 'undefined') {
          const recorder = new MediaRecorder(stream);
          mediaRecorderRef.current = recorder;
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
          };
          recorder.start();
        }
        liveMic = true;
      } catch {
        liveMic = false;
      }
    }
    setUsingRealMic(liveMic);

    const freqData = new Uint8Array(32);
    const animate = () => {
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        setEqBars(
          BASE_BARS.map((_, i) => {
            const val = freqData[(i * 2) % freqData.length] || 0;
            return Math.max(12, Math.min(58, Math.round((val / 255) * 56) + 12));
          })
        );
      } else {
        const t = performance.now() / 160;
        setEqBars(
          BASE_BARS.map((b, i) =>
            Math.max(12, Math.min(58, Math.round(b * (0.55 + 0.6 * Math.abs(Math.sin(t + i * 0.65))))))
          )
        );
      }
      animRef.current = requestAnimationFrame(animate);
    };
    animRef.current = requestAnimationFrame(animate);

    timerRef.current = window.setInterval(() => {
      secondsRef.current += 1;
      setRecordSeconds(secondsRef.current);
      if (secondsRef.current >= 30) {
        void toggleRecording();
      }
    }, 1000);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (uploadedPreview?.url) URL.revokeObjectURL(uploadedPreview.url);
    const previewUrl = URL.createObjectURL(file);
    setUploadedPreview({ name: file.name, url: previewUrl });
    setIsPlaying(false);
    setIsProcessing(true);

    try {
      const features = await extractClientAudioFeatures(file);
      const audioBase64 = file.size < 10 * 1024 * 1024 ? await blobToBase64(file) : undefined;
      await onAnalyzeAudio({
        filename: file.name,
        source: `Upload (${file.name})`,
        node: selectedNode,
        audioBase64,
        mimeType: file.type || 'audio/wav',
        features,
      });
      onNotify(
        autoEncrypt
          ? `Encrypted & analyzed ${file.name} via backend`
          : `Analyzed ${file.name} via backend`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Upload analysis failed', 'err');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recordedClip) return;
    setIsSaving(true);
    try {
      const audioBase64 =
        recordedClip.blob && recordedClip.blob.size < 8 * 1024 * 1024
          ? await blobToBase64(recordedClip.blob)
          : undefined;
      const features = recordedClip.blob ? await extractClientAudioFeatures(recordedClip.blob) : null;
      await onSaveClip({
        name: saveName.trim() || 'Recorded Wildlife Call',
        category: saveCategory,
        node: selectedNode,
        source: recordedClip.source,
        audioBase64,
        audioMime: recordedClip.mimeType,
        peakFreqKhz: features?.peakFreqKhz,
        peakTimeSec: features?.peakTimeSec,
        peakDb: features?.peakDb,
      });
      setRecordedClip(null);
      setSaveName('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save clip', 'err');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSimulateCall = async () => {
    if (speciesList.length === 0) return;
    const sp = speciesList[Math.floor(Math.random() * speciesList.length)];
    setIsProcessing(true);
    try {
      await onAnalyzeAudio({
        filename: `${sp.id}-field-sample.wav`,
        source: 'Simulated Stream',
        node: selectedNode,
        preferredSpeciesId: sp.id,
        features: {
          peakFreqKhz: sp.peakFreqKhz,
          peakTimeSec: 1.8,
          peakDb: -1.4,
          durationSec: 4.5,
        },
      });
      onNotify(`Identified ${sp.name} from simulated field stream`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Simulation failed', 'err');
    } finally {
      setIsProcessing(false);
    }
  };

  const togglePlayback = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Mic className="h-5 w-5 text-[#34D399]" />
          <div>
            <h2 className={`font-[var(--font-display)] font-bold text-[#F3F4F6] ${compact ? 'text-[18px]' : 'text-[22px]'}`}>
              {title}
            </h2>
            {subtitle && <p className="text-[13px] text-[#9CA3AF]">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              aria-label="Audio input source"
              value={audioSource}
              onChange={(e) => setAudioSource(e.target.value)}
              disabled={isRecording}
              className="cursor-pointer appearance-none rounded-full border border-[#22302A] bg-[#192420] py-1.5 pl-4 pr-9 text-[12px] font-medium text-[#F3F4F6] focus:border-[#34D399] focus:outline-none disabled:opacity-60"
            >
              <option value="Microphone">Microphone</option>
              <option value="AudioMoth Field Recorder">AudioMoth Field Recorder</option>
              <option value="Song Meter Mini">Song Meter Mini</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          </div>
          {!compact && (
            <span className="rounded-full border border-[#22302A] bg-[#142E24] px-3 py-1.5 font-mono text-[11px] font-medium text-[#BEFFDC]">
              {sampleRate}
            </span>
          )}
        </div>
      </header>

      <div
        className={`flex flex-col items-center gap-4 ${
          compact ? 'py-2' : 'rounded-xl border border-[#22302A] bg-[#070B12] px-6 py-8'
        }`}
      >
        <div className="flex w-full items-center justify-center gap-6">
          <div className="hidden h-16 flex-1 items-center justify-end gap-1.5 sm:flex" aria-hidden="true">
            {eqBars.map((height, i) => (
              <span
                key={`l-${i}`}
                className={`w-1.5 rounded-full transition-all duration-150 ${
                  isRecording ? 'bg-[#34D399]' : 'bg-[#34D399]/45'
                }`}
                style={{ height: `${height}px` }}
              />
            ))}
          </div>

          <div className="relative flex shrink-0 items-center justify-center">
            <span className="mic-pulse-ring pointer-events-none absolute h-24 w-24 rounded-full border border-[#34D399]/40" />
            <span className="mic-pulse-ring-delayed pointer-events-none absolute h-20 w-20 rounded-full border border-[#34D399]/60" />
            <button
              type="button"
              onClick={() => void toggleRecording()}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop Recording' : 'Tap to Start Recording'}
              className={`relative z-10 inline-flex h-16 w-16 items-center justify-center rounded-full shadow-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399] disabled:opacity-60 ${
                isRecording
                  ? 'bg-[#FF5449] text-[#0A0F0D]'
                  : 'bg-[#34D399] text-[#0A0F0D] hover:bg-[#22C55E]'
              }`}
            >
              {isProcessing ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : isRecording ? (
                <Square className="h-6 w-6 fill-current" />
              ) : (
                <Mic className="h-7 w-7" />
              )}
            </button>
          </div>

          <div className="hidden h-16 flex-1 items-center justify-start gap-1.5 sm:flex" aria-hidden="true">
            {[...eqBars].reverse().map((height, i) => (
              <span
                key={`r-${i}`}
                className={`w-1.5 rounded-full transition-all duration-150 ${
                  isRecording ? 'bg-[#34D399]' : 'bg-[#34D399]/45'
                }`}
                style={{ height: `${height}px` }}
              />
            ))}
          </div>
        </div>

        <p className="font-mono text-[13px] tabular-nums text-[#9CA3AF]">
          {isProcessing
            ? 'Running backend spectral analysis...'
            : isRecording
              ? `${usingRealMic ? 'LIVE MIC' : 'SIMULATED STREAM'} • 00:${String(recordSeconds).padStart(2, '0')} / 00:30`
              : `Tap to Start Recording (Max 30s) • ${audioSource}`}
        </p>

        <div className="flex w-full max-w-md items-center gap-4">
          <div className="h-px flex-1 bg-[#22302A]" />
          <span className="text-[12px] font-medium text-[#9CA3AF]">or</span>
          <div className="h-px flex-1 bg-[#22302A]" />
        </div>

        <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            disabled={isRecording || isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-w-[200px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#22302A] bg-[#192420] px-5 py-2.5 text-[14px] font-medium text-[#F3F4F6] transition-colors hover:border-[#34D399] hover:bg-[#142E24] disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4 text-[#34D399]" />
            <span>Upload Audio File</span>
            {autoEncrypt && <Lock className="h-3.5 w-3.5 text-[#34D399]/80" />}
          </button>

          <button
            type="button"
            disabled={isRecording || isProcessing}
            onClick={() => void handleSimulateCall()}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#34D399]/35 bg-[#142E24] px-5 py-2.5 text-[13.5px] font-medium text-[#BEFFDC] transition-colors hover:border-[#34D399] hover:bg-[#1B3B2E] disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4 text-[#34D399]" />
            <span>Simulate Field Call</span>
          </button>

          {!compact && onOpenAnalyse && (
            <button
              type="button"
              onClick={onOpenAnalyse}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-[#22302A] bg-[#192420] px-5 py-2.5 text-[13.5px] font-medium text-[#F3F4F6] hover:border-[#34D399]"
            >
              <span>Open in Analyse</span>
            </button>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />

        {uploadedPreview && (
          <div className="flex w-full max-w-md items-center justify-between gap-3 rounded-xl border border-[#22302A] bg-[#192420] p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlayback}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#34D399] text-[#0A0F0D]"
                aria-label={isPlaying ? 'Pause uploaded audio' : 'Play uploaded audio'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>
              <span className="truncate text-[13px] text-[#F3F4F6]">{uploadedPreview.name}</span>
            </div>
            <span className="shrink-0 text-[11.5px] font-medium text-[#34D399]">Analyzed</span>
            <audio
              ref={audioRef}
              src={uploadedPreview.url}
              onEnded={() => setIsPlaying(false)}
              className="hidden"
            />
          </div>
        )}

        {recordedClip && (
          <form
            onSubmit={(e) => void handleSaveSubmit(e)}
            className="flex w-full max-w-2xl flex-wrap items-center gap-2.5 rounded-xl border border-[#34D399]/70 bg-[#192420] p-3.5"
          >
            <span className="shrink-0 font-mono text-[12px] font-medium text-[#34D399]">
              Captured {recordedClip.durationLabel}
            </span>
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Species or animal call name..."
              className="min-w-[170px] flex-1 rounded-full border border-[#22302A] bg-[#111916] px-4 py-1.5 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            />
            <select
              aria-label="Wildlife category"
              value={saveCategory}
              onChange={(e) => setSaveCategory(e.target.value as WildlifeCategory)}
              className="rounded-full border border-[#22302A] bg-[#111916] px-3 py-1.5 text-[12px] font-medium text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            >
              <option value="Bird">Bird</option>
              <option value="Animal">Animal</option>
            </select>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save to Dataset'}</span>
            </button>
          </form>
        )}
      </div>
    </section>
  );
};
