import React, { useEffect, useState } from 'react';
import { Brain, RefreshCw, CheckCircle2, Layers } from 'lucide-react';
import { api, formatRelativeTime } from '../api/client';
import type { TrainedModelInfo } from '../types';

interface AiModelPanelProps {
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
}

export const AiModelPanel: React.FC<AiModelPanelProps> = ({ onNotify }) => {
  const [model, setModel] = useState<TrainedModelInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [training, setTraining] = useState(false);

  const loadModel = async () => {
    setLoading(true);
    try {
      const res = await api.getModelInfo();
      setModel(res.model);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load AI model info', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadModel();
  }, []);

  const handleRetrain = async () => {
    setTraining(true);
    try {
      const res = await api.trainModel(100);
      setModel(res.model);
      onNotify(
        `Retrained ${res.model.version}: ${res.model.metrics.valAccuracy}% Val Accuracy (PR-AUC ${res.model.metrics.prAuc})`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Model retraining failed', 'err');
    } finally {
      setTraining(false);
    }
  };

  if (loading && !model) {
    return (
      <div className="rounded-2xl border border-[#22302A] bg-[#111916] p-6 text-[13px] text-[#9CA3AF]">
        Loading trained bioacoustic AI model telemetry...
      </div>
    );
  }

  if (!model) return null;

  return (
    <section className="flex flex-col gap-5 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#22302A] bg-[#142E24] text-[#34D399]">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
                Trained Bioacoustic AI Module
              </h2>
              <span className="rounded-full bg-[#142E24] px-2.5 py-0.5 font-mono text-[11px] text-[#BEFFDC]">
                {model.version}
              </span>
            </div>
            <p className="text-[12.5px] text-[#9CA3AF]">
              {model.architecture} • Trained {formatRelativeTime(model.trainedAt)} ({model.trainCount} train / {model.valCount} val)
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={training}
          onClick={() => void handleRetrain()}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-2 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${training ? 'animate-spin' : ''}`} />
          <span>{training ? 'Training 100 Epochs...' : 'Retrain AI Model'}</span>
        </button>
      </header>

      {/* Top Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#22302A] bg-[#192420] p-3.5">
          <span className="text-[11.5px] text-[#9CA3AF]">Validation Accuracy</span>
          <p className="mt-1 font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#34D399]">
            {model.metrics.valAccuracy}%
          </p>
        </div>
        <div className="rounded-xl border border-[#22302A] bg-[#192420] p-3.5">
          <span className="text-[11.5px] text-[#9CA3AF]">Macro F1 Score</span>
          <p className="mt-1 font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#F3F4F6]">
            {model.metrics.macroF1.toFixed(3)}
          </p>
        </div>
        <div className="rounded-xl border border-[#22302A] bg-[#192420] p-3.5">
          <span className="text-[11.5px] text-[#9CA3AF]">Model PR-AUC</span>
          <p className="mt-1 font-[var(--font-display)] text-[22px] font-bold tabular-nums text-[#BEFFDC]">
            {model.metrics.prAuc.toFixed(3)}
          </p>
        </div>
        <div className="rounded-xl border border-[#22302A] bg-[#192420] p-3.5">
          <span className="text-[11.5px] text-[#9CA3AF]">Cross-Entropy Loss</span>
          <p className="mt-1 font-mono text-[20px] font-bold tabular-nums text-[#F3F4F6]">
            {model.metrics.finalLoss.toFixed(4)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Per-Class Evaluation Table */}
        <div className="overflow-x-auto rounded-xl border border-[#22302A] lg:col-span-7">
          <table className="w-full border-collapse text-left text-[12.5px]">
            <thead className="border-b border-[#22302A] bg-[#192420] text-[11.5px] text-[#9CA3AF]">
              <tr>
                <th className="px-3.5 py-2.5">Species Class</th>
                <th className="px-3.5 py-2.5">Precision</th>
                <th className="px-3.5 py-2.5">Recall</th>
                <th className="px-3.5 py-2.5">F1</th>
                <th className="px-3.5 py-2.5 text-right">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#22302A]">
              {model.perClass.map((row) => (
                <tr key={row.speciesId} className="hover:bg-[#192420]/40">
                  <td className="px-3.5 py-2 font-medium text-[#F3F4F6]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                      {row.name}
                    </span>
                  </td>
                  <td className="px-3.5 py-2 font-mono tabular-nums text-[#BEFFDC]">
                    {(row.precision * 100).toFixed(1)}%
                  </td>
                  <td className="px-3.5 py-2 font-mono tabular-nums text-[#BEFFDC]">
                    {(row.recall * 100).toFixed(1)}%
                  </td>
                  <td className="px-3.5 py-2 font-mono tabular-nums text-[#34D399]">
                    {row.f1.toFixed(3)}
                  </td>
                  <td className="px-3.5 py-2 text-right font-mono tabular-nums text-[#9CA3AF]">
                    {row.support}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Top Acoustic Feature Weights */}
        <div className="flex flex-col gap-2.5 rounded-xl border border-[#22302A] bg-[#070B12] p-4 lg:col-span-5">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#F3F4F6]">
            <Layers className="h-4 w-4 text-[#34D399]" />
            <span>Top Learned Spectral Features (|W|)</span>
          </div>
          {model.featureImportance.slice(0, 6).map((f) => {
            const maxW = model.featureImportance[0]?.weight || 1;
            const pct = Math.min(100, Math.round((f.weight / maxW) * 100));
            return (
              <div key={f.name} className="flex flex-col gap-1">
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-[#9CA3AF]">{f.name}</span>
                  <span className="text-[#34D399]">{f.weight.toFixed(2)}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#192420]">
                  <div className="h-full rounded-full bg-[#34D399]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
