import React, { useEffect, useRef, useState } from 'react';
import type { SpectrogramBurst } from '../types';

interface SpectrogramCanvasProps {
  bursts: SpectrogramBurst[];
  audioUrl?: string | null;
  peakFreqKhz?: number;
  peakTimeSec?: number;
  playbackProgress?: number | null;
  onHoverReadout: (text: string) => void;
}

export const SpectrogramCanvas: React.FC<SpectrogramCanvasProps> = ({
  bursts,
  audioUrl,
  peakFreqKhz,
  peakTimeSec,
  playbackProgress = null,
  onHoverReadout,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const matrixRef = useRef<{ cols: number; rows: number; data: Float32Array } | null>(null);
  const peakRef = useRef({ freq: peakFreqKhz ?? 4.2, time: peakTimeSec ?? 2.3, db: '-1.8' });
  const [hoverPt, setHoverPt] = useState<{ x: number; y: number } | null>(null);
  const [decodedMatrix, setDecodedMatrix] = useState<{ cols: number; rows: number; data: Float32Array } | null>(null);

  useEffect(() => {
    if (!audioUrl) {
      setDecodedMatrix(null);
      return;
    }
    let cancelled = false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    fetch(audioUrl)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error('audio fetch failed'))))
      .then((buf) => {
        const ctx = new AudioCtx();
        return ctx.decodeAudioData(buf).finally(() => ctx.close().catch(() => {}));
      })
      .then((audioBuf) => {
        if (cancelled || !audioBuf) return;
        const sr = audioBuf.sampleRate;
        const data = audioBuf.getChannelData(0);
        const cols = 170;
        const rows = 52;
        const matrix = new Float32Array(cols * rows);
        const maxSamples = Math.min(data.length, sr * 5);
        const winSize = 256;
        let maxE = 1e-6;

        for (let c = 0; c < cols; c++) {
          const start = Math.floor((c / cols) * Math.max(1, maxSamples - winSize));
          for (let r = 0; r < rows; r++) {
            const targetFreq = ((rows - 1 - r) / (rows - 1)) * 8000;
            const omega = (2 * Math.PI * targetFreq) / sr;
            let re = 0;
            let im = 0;
            for (let n = 0; n < winSize; n += 2) {
              const sample = data[start + n] || 0;
              const hann = 0.5 * (1 - Math.cos((2 * Math.PI * n) / winSize));
              re += sample * hann * Math.cos(omega * n);
              im -= sample * hann * Math.sin(omega * n);
            }
            const mag = Math.hypot(re, im) / (winSize / 2);
            matrix[c * rows + r] = mag;
            if (mag > maxE) maxE = mag;
          }
        }
        for (let i = 0; i < matrix.length; i++) {
          matrix[i] = Math.min(1, Math.pow(matrix[i] / maxE, 0.65));
        }
        setDecodedMatrix({ cols, rows, data: matrix });
      })
      .catch(() => {
        if (!cancelled) setDecodedMatrix(null);
      });

    return () => {
      cancelled = true;
    };
  }, [audioUrl]);

  useEffect(() => {
    const cols = 170;
    const rows = 52;
    const matrix = new Float32Array(cols * rows);
    let peakVal = 0;
    let peakFreq = peakFreqKhz ?? 3.4;
    let peakTime = peakTimeSec ?? 1.8;

    if (decodedMatrix) {
      matrix.set(decodedMatrix.data);
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          const v = matrix[c * rows + r];
          if (v > peakVal) {
            peakVal = v;
            peakTime = (c / (cols - 1)) * 5;
            peakFreq = ((rows - 1 - r) / (rows - 1)) * 8;
          }
        }
      }
    } else {
      const safeBursts = bursts && bursts.length > 0
        ? bursts
        : [{ t: 1.8, f: 3.4, rt: 0.22, rf: 0.85, amp: 0.95 }];

      for (let c = 0; c < cols; c++) {
        const tSec = (c / (cols - 1)) * 5;
        for (let r = 0; r < rows; r++) {
          const fKHz = ((rows - 1 - r) / (rows - 1)) * 8;
          let energy = fKHz < 0.55 ? 0.08 + 0.04 * Math.sin(tSec * 5 + fKHz * 4) : 0.02;
          for (const b of safeBursts) {
            const dt = (tSec - b.t) / (b.rt || 0.2);
            const df = (fKHz - b.f) / (b.rf || 0.8);
            const d2 = dt * dt + df * df;
            if (d2 < 3.2) {
              energy += (b.amp || 0.95) * Math.exp(-d2 * 1.85);
            }
            const dfHarm = (fKHz - Math.min(7.8, b.f * 1.55)) / ((b.rf || 0.8) * 0.65);
            const d2Harm = dt * dt + dfHarm * dfHarm;
            if (b.f < 4.5 && d2Harm < 2.2) {
              energy += 0.35 * (b.amp || 0.95) * Math.exp(-d2Harm * 2.1);
            }
          }
          const clamped = Math.min(1, energy);
          matrix[c * rows + r] = clamped;
          if (clamped > peakVal) {
            peakVal = clamped;
            peakTime = tSec;
            peakFreq = fKHz;
          }
        }
      }
    }

    const peakDb = (20 * Math.log10(Math.max(0.01, peakVal))).toFixed(1);
    matrixRef.current = { cols, rows, data: matrix };
    peakRef.current = { freq: peakFreq, time: peakTime, db: peakDb };
    onHoverReadout(`Peak: ${peakFreq.toFixed(1)} kHz @ ${peakTime.toFixed(1)}s • ${peakDb} dBFS`);
  }, [bursts, decodedMatrix, peakFreqKhz, peakTimeSec, onHoverReadout]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const mat = matrixRef.current;
    if (!canvas || !mat) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const { cols, rows, data } = mat;

    ctx.fillStyle = '#070B12';
    ctx.fillRect(0, 0, w, h);

    const heatColor = (intensity: number) => {
      if (intensity < 0.22) return `rgba(16, 42, 66, ${(intensity * 2.5).toFixed(2)})`;
      if (intensity < 0.52) return `rgba(13, 148, 136, ${(0.45 + intensity * 0.6).toFixed(2)})`;
      if (intensity < 0.8) return `rgba(52, 211, 153, ${(0.72 + intensity * 0.28).toFixed(2)})`;
      return 'rgba(250, 204, 21, 0.96)';
    };

    const cw = w / cols;
    const ch = h / rows;
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const v = data[c * rows + r];
        if (v > 0.08) {
          ctx.fillStyle = heatColor(v);
          ctx.fillRect(c * cw, r * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }
    }

    ctx.strokeStyle = 'rgba(34, 48, 42, 0.55)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(0, Math.round(h * frac) + 0.5);
      ctx.lineTo(w, Math.round(h * frac) + 0.5);
      ctx.stroke();
    });
    [0.2, 0.4, 0.6, 0.8].forEach((frac) => {
      ctx.beginPath();
      ctx.moveTo(Math.round(w * frac) + 0.5, 0);
      ctx.lineTo(Math.round(w * frac) + 0.5, h);
      ctx.stroke();
    });

    const pk = peakRef.current;
    const px = (pk.time / 5) * w;
    const py = (1 - pk.freq / 8) * h;
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.moveTo(0, py);
    ctx.lineTo(w, py);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Live playback cursor
    if (playbackProgress !== null && playbackProgress >= 0 && playbackProgress <= 1) {
      const cx = playbackProgress * w;
      ctx.save();
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, h);
      ctx.stroke();
      ctx.fillStyle = '#34D399';
      ctx.beginPath();
      ctx.arc(cx, 7, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (hoverPt) {
      ctx.save();
      ctx.strokeStyle = 'rgba(243, 244, 246, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPt.x, 0);
      ctx.lineTo(hoverPt.x, h);
      ctx.moveTo(0, hoverPt.y);
      ctx.lineTo(w, hoverPt.y);
      ctx.stroke();
      ctx.restore();
    }
  }, [bursts, decodedMatrix, hoverPt, playbackProgress]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const mat = matrixRef.current;
    if (!canvas || !mat) return;
    const rect = canvas.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top) / rect.height));
    const c = Math.min(mat.cols - 1, Math.floor(rx * mat.cols));
    const r = Math.min(mat.rows - 1, Math.floor((1 - ry) * mat.rows));
    const energy = mat.data[c * mat.rows + r] || 0.01;
    const db = (20 * Math.log10(Math.max(0.01, energy))).toFixed(1);
    setHoverPt({ x: rx * canvas.width, y: (1 - ry) * canvas.height });
    onHoverReadout(`${(ry * 8).toFixed(1)} kHz @ ${(rx * 5).toFixed(1)}s • ${db} dBFS`);
  };

  const handleMouseLeave = () => {
    setHoverPt(null);
    const pk = peakRef.current;
    onHoverReadout(`Peak: ${pk.freq.toFixed(1)} kHz @ ${pk.time.toFixed(1)}s • ${pk.db} dBFS`);
  };

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={210}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="block h-52 w-full cursor-crosshair"
    />
  );
};
