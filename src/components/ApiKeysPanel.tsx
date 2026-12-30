import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  Plus,
  Copy,
  Check,
  ShieldAlert,
  Trash2,
  Ban,
  Terminal,
  Play,
  Activity,
  Lock,
} from 'lucide-react';
import { api, formatRelativeTime } from '../api/client';
import type { ApiKeyRecord, AuditLogRecord, AuthUser } from '../types';

interface ApiKeysPanelProps {
  user: AuthUser | null;
  onOpenLogin: () => void;
  onNotify: (msg: string, tone?: 'ok' | 'err') => void;
  onMetricsChanged: () => void;
}

const ALL_SCOPES = ['read', 'analyze', 'write', 'admin'] as const;

export const ApiKeysPanel: React.FC<ApiKeysPanelProps> = ({
  user,
  onOpenLogin,
  onNotify,
  onMetricsChanged,
}) => {
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const [newName, setNewName] = useState('');
  const [env, setEnv] = useState<'live' | 'field'>('field');
  const [scopes, setScopes] = useState<string[]>(['read', 'analyze']);
  const [rateLimit, setRateLimit] = useState(60);
  const [creating, setCreating] = useState(false);

  const [revealedSecret, setRevealedSecret] = useState<{ name: string; secret: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const [testKeyInput, setTestKeyInput] = useState('');
  const [testEndpoint, setTestEndpoint] = useState('/api/v1/detections');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [keyRes, logRes] = await Promise.all([api.listApiKeys(), api.getAuditLogs(12)]);
      setKeys(keyRes.keys);
      setLogs(logRes.logs);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load API keys', 'err');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      void loadData();
    } else {
      setKeys([]);
      setLogs([]);
    }
  }, [user?.id]);

  const toggleScope = (scope: string) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (scopes.length === 0) {
      onNotify('Select at least one scope', 'err');
      return;
    }
    setCreating(true);
    try {
      const res = await api.createApiKey({
        name: newName.trim(),
        environment: env,
        scopes,
        rateLimitPerMin: rateLimit,
      });
      setRevealedSecret({ name: res.key.name, secret: res.secret });
      setTestKeyInput(res.secret);
      setNewName('');
      await loadData();
      onMetricsChanged();
      onNotify(`Generated API key "${res.key.name}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not create API key', 'err');
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
      onNotify('API key copied to clipboard');
    } catch {
      onNotify('Select and copy the key manually', 'err');
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await api.revokeApiKey(id);
      await loadData();
      onMetricsChanged();
      onNotify('API key revoked');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Revoke failed', 'err');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteApiKey(id);
      await loadData();
      onMetricsChanged();
      onNotify('API key deleted');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed', 'err');
    }
  };

  const handleTestKey = async () => {
    if (!testKeyInput.trim()) {
      setTestError('Paste an active API key first (or generate one above).');
      return;
    }
    setTesting(true);
    setTestResult(null);
    setTestError(null);
    try {
      const data = await api.testPublicApiKey(testKeyInput.trim(), testEndpoint);
      setTestResult(JSON.stringify(data, null, 2).slice(0, 1400));
      await loadData();
      onMetricsChanged();
      onNotify(`API Key test succeeded (${testEndpoint})`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'API key rejected');
    } finally {
      setTesting(false);
    }
  };

  if (!user) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#22302A] bg-[#142E24] text-[#34D399]">
          <Lock className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
            Developer API Keys
          </h2>
          <p className="mt-1 max-w-md text-[13px] text-[#9CA3AF]">
            Sign in with your CWS researcher account to generate scoped API keys for AudioMoth nodes, external scripts, and the <code className="font-mono text-[#34D399]">/api/v1/*</code> endpoints.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenLogin}
          className="rounded-full bg-[#34D399] px-6 py-2 text-[13px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
        >
          Sign In to Manage API Keys
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-[#22302A] bg-[#111916] p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <KeyRound className="h-5 w-5 text-[#34D399]" />
          <div>
            <h2 className="font-[var(--font-display)] text-[18px] font-bold text-[#F3F4F6]">
              Developer API Keys
            </h2>
            <p className="text-[13px] text-[#9CA3AF]">
              SHA-256 hashed keys with scopes &amp; sliding-window rate limits for <code className="font-mono text-[#34D399]">X-API-Key</code> access
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#22302A] bg-[#142E24] px-3 py-1 font-mono text-[11px] text-[#BEFFDC]">
          {keys.filter((k) => k.status === 'active').length} Active Keys
        </span>
      </header>

      {/* Create Key Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="flex flex-col gap-3 rounded-xl border border-[#22302A] bg-[#192420] p-4"
      >
        <div className="grid gap-3 sm:grid-cols-12">
          <input
            type="text"
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Key label (e.g., AudioMoth Node #05 Ingest)"
            className="rounded-lg border border-[#22302A] bg-[#111916] px-3.5 py-2 text-[13px] text-[#F3F4F6] placeholder-[#9CA3AF] focus:border-[#34D399] focus:outline-none sm:col-span-6"
          />
          <select
            value={env}
            onChange={(e) => setEnv(e.target.value as 'live' | 'field')}
            className="rounded-lg border border-[#22302A] bg-[#111916] px-3 py-2 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none sm:col-span-3"
          >
            <option value="field">cws_field_*</option>
            <option value="live">cws_live_*</option>
          </select>
          <input
            type="number"
            min={10}
            max={600}
            value={rateLimit}
            onChange={(e) => setRateLimit(Number(e.target.value))}
            title="Rate limit per minute"
            className="rounded-lg border border-[#22302A] bg-[#111916] px-3 py-2 font-mono text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none sm:col-span-3"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] text-[#9CA3AF]">Scopes:</span>
            {ALL_SCOPES.map((sc) => {
              const active = scopes.includes(sc);
              return (
                <button
                  key={sc}
                  type="button"
                  onClick={() => toggleScope(sc)}
                  className={`rounded-full border px-3 py-1 font-mono text-[11px] transition-colors ${
                    active
                      ? 'border-[#34D399] bg-[#142E24] text-[#BEFFDC]'
                      : 'border-[#22302A] bg-[#111916] text-[#9CA3AF] hover:text-[#F3F4F6]'
                  }`}
                >
                  {sc}
                </button>
              );
            })}
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-5 py-2 text-[13px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? 'Generating...' : 'Generate API Key'}</span>
          </button>
        </div>
      </form>

      {/* One-time secret reveal */}
      {revealedSecret && (
        <div className="flex flex-col gap-2 rounded-xl border border-[#34D399] bg-[#142E24] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#BEFFDC]">
              <ShieldAlert className="h-4 w-4 text-[#34D399]" />
              <span>Copy your secret key now — "{revealedSecret.name}" (shown only once)</span>
            </div>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="text-[12px] text-[#BEFFDC]/70 hover:text-[#F3F4F6]"
            >
              Dismiss
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded-lg border border-[#22302A] bg-[#070B12] px-3 py-2 font-mono text-[12.5px] text-[#34D399]">
              {revealedSecret.secret}
            </code>
            <button
              type="button"
              onClick={() => void handleCopy(revealedSecret.secret)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#34D399] px-3.5 py-2 text-[12px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E]"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Keys Table */}
      <div className="overflow-x-auto rounded-xl border border-[#22302A]">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-[#22302A] bg-[#192420] text-[11.5px] font-medium text-[#9CA3AF]">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Prefix</th>
              <th className="px-4 py-2.5">Scopes</th>
              <th className="px-4 py-2.5">Usage</th>
              <th className="px-4 py-2.5">Last Used</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#22302A] text-[12.5px]">
            {loading && keys.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-5 text-center text-[#9CA3AF]">
                  Loading API keys...
                </td>
              </tr>
            ) : keys.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-5 text-center text-[#9CA3AF]">
                  No API keys created yet.
                </td>
              </tr>
            ) : (
              keys.map((k) => (
                <tr key={k.id} className="hover:bg-[#192420]/50">
                  <td className="px-4 py-2.5 font-medium text-[#F3F4F6]">{k.name}</td>
                  <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#34D399]">{k.keyPrefix}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {k.scopes.map((sc) => (
                        <span
                          key={sc}
                          className="rounded-full bg-[#192420] px-2 py-0.5 font-mono text-[10px] text-[#BEFFDC]"
                        >
                          {sc}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 font-mono tabular-nums text-[#F3F4F6]">
                    {k.usageCount} <span className="text-[#9CA3AF]">({k.rateLimitPerMin}/m)</span>
                  </td>
                  <td className="px-4 py-2.5 text-[#9CA3AF]">{formatRelativeTime(k.lastUsedAt)}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        k.status === 'active'
                          ? 'bg-[#142E24] text-[#BEFFDC]'
                          : 'bg-[#192420] text-[#FF5449]'
                      }`}
                    >
                      {k.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {k.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(k.id)}
                          title="Revoke key"
                          className="rounded-lg border border-[#22302A] bg-[#192420] p-1.5 text-[#9CA3AF] hover:border-[#FF5449] hover:text-[#FF5449]"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDelete(k.id)}
                        title="Delete key"
                        className="rounded-lg border border-[#22302A] bg-[#192420] p-1.5 text-[#9CA3AF] hover:border-[#FF5449] hover:text-[#FF5449]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Interactive API Playground */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#22302A] bg-[#070B12] p-4">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#F3F4F6]">
          <Terminal className="h-4 w-4 text-[#34D399]" />
          <span>Live Public API Tester (X-API-Key)</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-12">
          <input
            type="text"
            value={testKeyInput}
            onChange={(e) => setTestKeyInput(e.target.value)}
            placeholder="Paste cws_field_... or cws_live_... key"
            className="rounded-lg border border-[#22302A] bg-[#111916] px-3 py-2 font-mono text-[12px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none sm:col-span-6"
          />
          <select
            value={testEndpoint}
            onChange={(e) => setTestEndpoint(e.target.value)}
            className="rounded-lg border border-[#22302A] bg-[#111916] px-3 py-2 font-mono text-[12px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none sm:col-span-4"
          >
            <option value="/api/v1/detections">GET /api/v1/detections</option>
            <option value="/api/v1/species">GET /api/v1/species</option>
            <option value="/api/v1/nodes">GET /api/v1/nodes</option>
            <option value="/api/v1/metrics">GET /api/v1/metrics</option>
          </select>
          <button
            type="button"
            disabled={testing}
            onClick={() => void handleTestKey()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#34D399] px-4 py-2 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60 sm:col-span-2"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{testing ? '...' : 'Run'}</span>
          </button>
        </div>

        <pre className="overflow-x-auto rounded-lg border border-[#22302A] bg-[#0D1310] p-3 font-mono text-[11.5px] text-[#9CA3AF]">
{`curl -H "X-API-Key: ${testKeyInput || 'cws_field_YOUR_KEY'}" http://127.0.0.1:4000${testEndpoint}`}
        </pre>

        {testError && (
          <div className="rounded-lg border border-[#FF5449]/60 bg-[#FF5449]/10 p-3 font-mono text-[12px] text-[#FF5449]">
            {testError}
          </div>
        )}
        {testResult && (
          <pre className="max-h-56 overflow-auto rounded-lg border border-[#34D399]/35 bg-[#0D1310] p-3 font-mono text-[11.5px] text-[#BEFFDC]">
            {testResult}
          </pre>
        )}
      </div>

      {/* Recent Audit Log */}
      {logs.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#9CA3AF]">
            <Activity className="h-4 w-4 text-[#34D399]" />
            <span>Recent API Audit Log</span>
          </div>
          <div className="max-h-48 overflow-auto rounded-xl border border-[#22302A]">
            <table className="w-full border-collapse text-left font-mono text-[11px]">
              <thead className="sticky top-0 bg-[#192420] text-[#9CA3AF]">
                <tr>
                  <th className="px-3 py-2">Method</th>
                  <th className="px-3 py-2">Endpoint</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Auth</th>
                  <th className="px-3 py-2">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#22302A]">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-1.5 text-[#34D399]">{l.method}</td>
                    <td className="px-3 py-1.5 text-[#F3F4F6]">{l.path}</td>
                    <td
                      className={`px-3 py-1.5 ${
                        l.status_code >= 400 ? 'text-[#FF5449]' : 'text-[#22C55E]'
                      }`}
                    >
                      {l.status_code}
                    </td>
                    <td className="px-3 py-1.5 text-[#9CA3AF]">{l.actor}</td>
                    <td className="px-3 py-1.5 text-[#9CA3AF]">{l.duration_ms}ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
