import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  ShieldCheck,
  Cpu,
  Headphones,
  CheckCircle2,
  Sparkles,
  FileAudio,
} from 'lucide-react';
import { api } from '../api/client';
import { SpectrogramCanvas } from './SpectrogramCanvas';
import type { ReviewerSample, SampleAnalysisResult } from '../types';

interface ReviewerClipViewerProps {
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export const ReviewerClipViewer: React.FC<ReviewerClipViewerProps> = ({ onNotify }) => {
  const [samples, setSamples] = useState<ReviewerSample[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeClipId, setActiveClipId] = useState<string>('');
  const [specReadout, setSpecReadout] = useState('Hover spectrogram for kHz / dBFS');

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(4.5);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<SampleAnalysisResult | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getSamples()
      .then((res) => {
        if (cancelled) return;
        setSamples(res.samples);
        if (res.samples.length > 0) {
          setActiveClipId(res.samples[0].clipId);
          setDuration(res.samples[0].durationSec);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          onNotify(err instanceof Error ? err.message : 'Failed to load permitted samples', 'err');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [onNotify]);

  const activeSample = samples.find((s) => s.clipId === activeClipId) || samples[0] || null;

  // Reset player & run AI classification automatically when switching approved clip
  useEffect(() => {
    if (!activeSample) return;
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(activeSample.durationSec);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    let cancelled = false;
    setAnalyzing(true);
    api
      .analyzeSampleClip(activeSample.clipId)
      .then((res) => {
        if (!cancelled) setAiResult(res);
      })
      .catch(() => {
        if (!cancelled) setAiResult(null);
      })
      .finally(() => {
        if (!cancelled) setAnalyzing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSample?.clipId]);

  // Smooth playback cursor loop
  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }
    const tick = () => {
      if (audioRef.current) {
        setCurrentTime(audioRef.current.currentTime);
        if (Number.isFinite(audioRef.current.duration) && audioRef.current.duration > 0) {
          setDuration(audioRef.current.duration);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      try {
        await el.play();
        setIsPlaying(true);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Unable to play audio clip', 'err');
      }
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) audioRef.current.muted = next;
  };

  const handleRunClassifier = async () => {
    if (!activeSample) return;
    setAnalyzing(true);
    try {
      const res = await api.analyzeSampleClip(activeSample.clipId);
      setAiResult(res);
      onNotify(
        `Trained AI predicted ${res.prediction.name} (${res.prediction.confidence}%) for ${activeSample.clipId}`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Classification failed', 'err');
    } finally {
      setAnalyzing(false);
    }
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section className="flex flex-col gap-6">
      {/* Privacy & Reviewer Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#22302A] bg-gradient-to-r from-[#0F241B] to-[#132A20] p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#34D399]/30 bg-[#142E24] text-[#34D399]">
            <Headphones className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-[var(--font-display)] text-[22px] font-bold text-[#F3F4F6]">
                Reviewer Audio &amp; Spectrogram Viewer
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#34D399]/40 bg-[#142E24] px-3 py-0.5 text-[11.5px] font-medium text-[#BEFFDC]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                Permitted Sample Inputs Only
              </span>
            </div>
            <p className="mt-1 text-[13.5px] text-[#9CA3AF]">
              Open any approved wildlife audio clip, listen to the waveform, inspect its Mel-Spectrogram, and verify the trained AI prediction. Confidential recording locations and GPS coordinates are strictly redacted.
            </p>
          </div>
        </div>
        {activeSample && (
          <div className="flex flex-col items-end gap-1 rounded-xl border border-[#22302A] bg-[#0A0F0D]/70 px-4 py-2.5">
            <span className="text-[11px] uppercase tracking-wider text-[#9CA3AF]">Active Clip ID</span>
            <span className="font-mono text-[16px] font-bold text-[#34D399]">
              {activeSample.clipId}
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#22302A] bg-[#111916] p-8 text-center text-[#9CA3AF]">
          Loading permitted sample clips...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Permitted Sample Clip Selector */}
          <aside className="flex flex-col gap-3 rounded-2xl border border-[#22302A] bg-[#111916] p-5 lg:col-span-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileAudio className="h-4 w-4 text-[#34D399]" />
                <h2 className="font-[var(--font-display)] text-[16px] font-bold text-[#F3F4F6]">
                  Approved Sample Clips ({samples.length})
                </h2>
              </div>
              <span className="font-mono text-[11px] text-[#9CA3AF]">WAV 16kHz</span>
            </div>

            <ul className="flex flex-col gap-2">
              {samples.map((clip) => {
                const selected = clip.clipId === activeSample?.clipId;
                return (
                  <li key={clip.clipId}>
                    <button
                      type="button"
                      onClick={() => setActiveClipId(clip.clipId)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#34D399] bg-[#142E24]'
                          : 'border-[#22302A] bg-[#192420] hover:border-[#34D399]/60'
                      }`}
                    >
                      <img
                        src={clip.image}
                        alt={clip.name}
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#22302A] object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11.5px] font-semibold text-[#34D399]">
                            {clip.clipId}
                          </span>
                          <span className="font-mono text-[11px] text-[#9CA3AF]">
                            {clip.durationSec.toFixed(1)}s
                          </span>
                        </div>
                        <p className="truncate text-[13.5px] font-semibold text-[#F3F4F6]">
                          {clip.name}
                        </p>
                        <p className="truncate text-[11.5px] italic text-[#9CA3AF]">
                          {clip.scientific} • {clip.category}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          {/* Right: Audio Player + Spectrogram + Trained AI Output */}
          {activeSample && (
            <div className="flex flex-col gap-5 lg:col-span-8">
              {/* Audio Player Card */}
              <div className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[#34D399]/40 bg-[#142E24] px-3 py-0.5 font-mono text-[12px] font-semibold text-[#34D399]">
                        {activeSample.clipId}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#22302A] bg-[#192420] px-2.5 py-0.5 text-[11.5px] text-[#9CA3AF]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                        Location Redacted
                      </span>
                      <span className="rounded-full border border-[#22302A] bg-[#192420] px-2.5 py-0.5 text-[11.5px] text-[#9CA3AF]">
                        {activeSample.conservation}
                      </span>
                    </div>
                    <h2 className="mt-2 font-[var(--font-display)] text-[20px] font-bold text-[#F3F4F6]">
                      {activeSample.title}
                    </h2>
                    <p className="mt-0.5 text-[13px] text-[#9CA3AF]">{activeSample.notes}</p>
                  </div>

                  <button
                    type="button"
                    disabled={analyzing}
                    onClick={() => void handleRunClassifier()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-2 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
                  >
                    <Cpu className="h-4 w-4" />
                    <span>{analyzing ? 'Classifying...' : 'Classify with AI'}</span>
                  </button>
                </div>

                {/* Transport Controls */}
                <div className="flex items-center gap-3 rounded-xl border border-[#22302A] bg-[#070B12] p-3.5">
                  <button
                    type="button"
                    onClick={() => void togglePlay()}
                    aria-label={isPlaying ? 'Pause sample audio' : 'Play sample audio'}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#34D399] text-[#0A0F0D] shadow-md hover:bg-[#22C55E]"
                  >
                    {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
                  </button>

                  <div className="flex flex-1 flex-col gap-1">
                    <input
                      type="range"
                      min={0}
                      max={duration || 5}
                      step={0.05}
                      value={currentTime}
                      onChange={handleSeek}
                      aria-label="Audio playback progress"
                      className="w-full cursor-pointer accent-[#34D399]"
                    />
                    <div className="flex justify-between font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                      <span>{formatSec(currentTime)}</span>
                      <span>
                        {activeSample.sampleRate / 1000} kHz PCM • {(activeSample.sizeBytes / 1024).toFixed(0)} KB
                      </span>
                      <span>{formatSec(duration)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
                    className="rounded-lg border border-[#22302A] bg-[#111916] p-2 text-[#9CA3AF] hover:text-[#F3F4F6]"
                  >
                    {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>

                  <audio
                    ref={audioRef}
                    src={activeSample.audioUrl}
                    preload="auto"
                    onLoadedMetadata={(e) => {
                      const d = e.currentTarget.duration;
                      if (Number.isFinite(d) && d > 0) setDuration(d);
                    }}
                    onEnded={() => {
                      setIsPlaying(false);
                      setCurrentTime(0);
                    }}
                    className="hidden"
                  />
                </div>

                {/* Live Spectrogram */}
                <div className="flex flex-col gap-2 rounded-xl border border-[#22302A] bg-[#070B12] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-medium text-[#9CA3AF]">
                      Real-Time Mel-Spectrogram (0–8 kHz) — {activeSample.clipId}
                    </span>
                    <span className="font-mono text-[12px] tabular-nums text-[#34D399]">
                      {specReadout}
                    </span>
                  </div>
                  <div className="flex items-stretch gap-2">
                    <div className="flex flex-col justify-between py-1 text-right font-mono text-[11px] tabular-nums text-[#9CA3AF]">
                      <span>8k</span>
                      <span>6k</span>
                      <span>4k</span>
                      <span>2k</span>
                      <span>0</span>
                    </div>
                    <div className="flex-1 overflow-hidden rounded-lg border border-[#22302A]/70">
                      <SpectrogramCanvas
                        bursts={aiResult?.bursts || []}
                        audioUrl={activeSample.audioUrl}
                        peakFreqKhz={aiResult?.telemetry.peakFreqKhz}
                        peakTimeSec={aiResult?.telemetry.peakTimeSec}
                        playbackProgress={isPlaying || currentTime > 0 ? progress : null}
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
              </div>

              {/* Trained AI Inference Result */}
              {aiResult && (
                <div className="flex flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#34D399]" />
                      <h3 className="font-[var(--font-display)] text-[16px] font-bold text-[#F3F4F6]">
                        Trained AI Model Prediction
                      </h3>
                      <span className="rounded-full bg-[#192420] px-2.5 py-0.5 font-mono text-[11px] text-[#34D399]">
                        {aiResult.telemetry.modelVersion}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#34D399]/50 bg-[#142E24] px-3 py-1 text-[12px] font-semibold text-[#BEFFDC]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                      {aiResult.prediction.name} • {aiResult.prediction.confidence}%
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {aiResult.candidates.map((c) => (
                      <div
                        key={c.speciesId}
                        className="rounded-xl border border-[#22302A] bg-[#192420] p-3"
                      >
                        <div className="flex items-center justify-between text-[13px]">
                          <span className="font-semibold text-[#F3F4F6]">{c.name}</span>
                          <span className="font-mono text-[#34D399]">{c.confidence}%</span>
                        </div>
                        <p className="text-[11.5px] italic text-[#9CA3AF]">{c.scientific}</p>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#111916]">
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
          )}
        </div>
      )}
    </section>
  );
};
