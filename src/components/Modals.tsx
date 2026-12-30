import React, { useEffect, useState } from 'react';
import { X, RefreshCw, ShieldCheck, BatteryCharging, MapPin, LogIn, UserPlus } from 'lucide-react';
import { formatRelativeTime } from '../api/client';
import type { FieldNodeRecord, WildlifeCategory } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (name: string, email: string, password: string, role: string) => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onLogin, onRegister }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState('Field Bioacoustician');
  const [email, setEmail] = useState('phemanthsai2006@gmail.com');
  const [password, setPassword] = useState('CwsHemanth@2026');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await onLogin(email.trim(), password);
      } else {
        await onRegister(name.trim(), email.trim(), password, role.trim());
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Researcher Authentication"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0F0D]/80 p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-7 shadow-2xl"
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="text-[12px] font-medium text-[#34D399]">CWS Field Station Auth</span>
            <h2 className="font-[var(--font-display)] text-[20px] font-bold text-[#F3F4F6]">
              {mode === 'login' ? 'Researcher Sign In' : 'Create Researcher Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#192420] hover:text-[#F3F4F6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-full border border-[#22302A] bg-[#0D1310] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-medium transition-colors ${
              mode === 'login' ? 'bg-[#1B3B2E] text-[#BEFFDC]' : 'text-[#9CA3AF]'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setEmail('');
              setPassword('');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-1.5 text-[12.5px] font-medium transition-colors ${
              mode === 'register' ? 'bg-[#1B3B2E] text-[#BEFFDC]' : 'text-[#9CA3AF]'
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register</span>
          </button>
        </div>

        {mode === 'register' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#9CA3AF]">Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dr. Kavya Nair"
                className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2.5 text-[13.5px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-[#9CA3AF]">Role</span>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2.5 text-[13.5px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
              />
            </label>
          </>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-medium text-[#9CA3AF]">CWS Email</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@cwsindia.org"
            className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2.5 text-[13.5px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-medium text-[#9CA3AF]">Password</span>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2.5 text-[13.5px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
          />
        </label>

        {mode === 'login' && (
          <div className="rounded-xl border border-[#22302A] bg-[#0D1310] px-3.5 py-2 text-[11.5px] text-[#9CA3AF]">
            Researcher account: <code className="text-[#34D399]">phemanthsai2006@gmail.com</code> /{' '}
            <code className="text-[#34D399]">CwsHemanth@2026</code>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#FF5449]/60 bg-[#FF5449]/10 px-3.5 py-2 text-[12px] text-[#FF5449]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#22302A] bg-[#192420] px-5 py-2 text-[13px] font-medium text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-[#34D399] px-6 py-2 text-[13px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
          >
            {busy ? 'Authenticating...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AddDatasetModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    name: string;
    scientific: string;
    category: WildlifeCategory;
    node: string;
    confidence: number;
    notes: string;
    autoConfirm: boolean;
  }) => Promise<void>;
}

export const AddDatasetModal: React.FC<AddDatasetModalProps> = ({ open, onClose, onSubmit }) => {
  const [name, setName] = useState('');
  const [scientific, setScientific] = useState('');
  const [category, setCategory] = useState<WildlifeCategory>('Bird');
  const [node, setNode] = useState('Node #04');
  const [confidence, setConfidence] = useState('94.5');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        scientific: scientific.trim() || 'Species sp.',
        category,
        node,
        confidence: Math.max(10, Math.min(99.9, parseFloat(confidence) || 90)),
        notes: notes.trim() || `Manually added to CWS encrypted dataset archive via ${node}.`,
        autoConfirm: true,
      });
      setName('');
      setScientific('');
      setNotes('');
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add Species to Dataset"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0F0D]/80 p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-[#22302A] bg-[#111916] p-7 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-[var(--font-display)] text-[19px] font-bold text-[#F3F4F6]">
            Add Species to Dataset
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#192420] hover:text-[#F3F4F6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[#9CA3AF]">Species / Animal Name</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Malabar Whistling Thrush"
              className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[#9CA3AF]">Scientific Name</span>
            <input
              type="text"
              value={scientific}
              onChange={(e) => setScientific(e.target.value)}
              placeholder="Myophonus horsfieldii"
              className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 text-[13px] italic text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[#9CA3AF]">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as WildlifeCategory)}
              className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            >
              <option value="Bird">Bird</option>
              <option value="Animal">Animal</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[#9CA3AF]">Field Node</span>
            <select
              value={node}
              onChange={(e) => setNode(e.target.value)}
              className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
            >
              <option value="Node #01">Node #01</option>
              <option value="Node #02">Node #02</option>
              <option value="Node #03">Node #03</option>
              <option value="Node #04">Node #04</option>
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-medium text-[#9CA3AF]">Confidence (%)</span>
          <input
            type="number"
            min={10}
            max={99.9}
            step={0.1}
            value={confidence}
            onChange={(e) => setConfidence(e.target.value)}
            className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 font-mono text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[12px] font-medium text-[#9CA3AF]">Field Notes (Optional)</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Acoustic habitat details, call cadence..."
            className="rounded-xl border border-[#22302A] bg-[#192420] px-3.5 py-2 text-[13px] text-[#F3F4F6] focus:border-[#34D399] focus:outline-none"
          />
        </label>

        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[#22302A] bg-[#192420] px-5 py-2 text-[13px] font-medium text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-[#34D399] px-6 py-2 text-[13px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
          >
            {busy ? 'Saving...' : 'Add to Dataset'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface FieldMapModalProps {
  open: boolean;
  nodes: FieldNodeRecord[];
  selectedNodeId: string;
  gpsVisible: boolean;
  onSelectNode: (id: string) => void;
  onSyncNode: (id: string) => Promise<void>;
  onClose: () => void;
}

const NODE_PLOT_POS: Record<string, { x: number; y: number }> = {
  'Node #01': { x: 130, y: 120 },
  'Node #02': { x: 310, y: 165 },
  'Node #03': { x: 440, y: 230 },
  'Node #04': { x: 245, y: 78 },
};

export const FieldMapModal: React.FC<FieldMapModalProps> = ({
  open,
  nodes,
  selectedNodeId,
  gpsVisible,
  onSelectNode,
  onSyncNode,
  onClose,
}) => {
  const [syncingId, setSyncingId] = useState<string | null>(null);

  if (!open) return null;

  const activeNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];

  const handleSync = async (id: string) => {
    setSyncingId(id);
    try {
      await onSyncNode(id);
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bannerghatta Transect Map"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0F0D]/80 p-6 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-3xl flex-col gap-5 rounded-2xl border border-[#22302A] bg-[#111916] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MapPin className="h-5 w-5 text-[#34D399]" />
            <div>
              <h2 className="font-[var(--font-display)] text-[19px] font-bold text-[#F3F4F6]">
                Bannerghatta Forest Acoustic Transect
              </h2>
              <p className="text-[12.5px] text-[#9CA3AF]">
                {gpsVisible
                  ? 'Exact GPS coordinates unmasked for authorized CWS ecologist.'
                  : 'Coordinates masked under CWS Poaching-Protection Policy.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="rounded-lg p-1 text-[#9CA3AF] hover:bg-[#192420] hover:text-[#F3F4F6]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Stylized Forest Transect SVG Map */}
        <div className="overflow-hidden rounded-xl border border-[#22302A] bg-[#070B12]">
          <svg viewBox="0 0 560 280" className="h-64 w-full">
            <defs>
              <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse">
                <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#182420" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="560" height="280" fill="url(#grid)" />
            {/* Forest contours */}
            <path
              d="M40 220 C120 150, 210 190, 290 110 C350 55, 445 95, 520 60"
              fill="none"
              stroke="#1B3B2E"
              strokeWidth="44"
              strokeLinecap="round"
              opacity="0.45"
            />
            {/* Transect link line */}
            <polyline
              points="130,120 245,78 310,165 440,230"
              fill="none"
              stroke="#34D399"
              strokeOpacity="0.45"
              strokeDasharray="6 6"
              strokeWidth="2"
            />
            {nodes.map((node) => {
              const pt = NODE_PLOT_POS[node.id] || { x: 260, y: 140 };
              const selected = node.id === selectedNodeId;
              return (
                <g
                  key={node.id}
                  onClick={() => onSelectNode(node.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={selected ? 26 : 18}
                    fill={node.status === 'Connected' ? '#34D399' : '#F59E0B'}
                    opacity={selected ? 0.2 : 0.1}
                  />
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={selected ? 9 : 6.5}
                    fill={node.status === 'Connected' ? '#34D399' : '#F59E0B'}
                    stroke="#0A0F0D"
                    strokeWidth="2.5"
                  />
                  <text
                    x={pt.x}
                    y={pt.y - 16}
                    textAnchor="middle"
                    fill="#F3F4F6"
                    fontSize="11"
                    fontFamily="Fira Code, monospace"
                    fontWeight="600"
                  >
                    {node.id}
                  </text>
                  <text
                    x={pt.x}
                    y={pt.y + 24}
                    textAnchor="middle"
                    fill="#9CA3AF"
                    fontSize="10"
                    fontFamily="Inter, sans-serif"
                  >
                    {node.zone}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Active Node Telemetry Strip */}
        {activeNode && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#22302A] bg-[#192420] p-4">
            <div className="flex flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[12px] font-semibold text-[#34D399]">{activeNode.id}</span>
                <span className="text-[14px] font-semibold text-[#F3F4F6]">{activeNode.name}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#142E24] px-2 py-0.5 text-[11px] text-[#BEFFDC]">
                  <BatteryCharging className="h-3.5 w-3.5 text-[#34D399]" />
                  {activeNode.battery}%
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#9CA3AF]">
                <span>{activeNode.location}</span>
                <span className="font-mono text-[#F3F4F6]">{activeNode.coordinates}</span>
                <span>{activeNode.recordingsToday} clips today</span>
                <span>Synced {formatRelativeTime(activeNode.lastSyncAt)}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {!gpsVisible && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#22302A] bg-[#111916] px-2.5 py-1 text-[11px] text-[#9CA3AF]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
                  GPS Masked
                </span>
              )}
              <button
                type="button"
                disabled={syncingId === activeNode.id}
                onClick={() => void handleSync(activeNode.id)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#34D399] px-4 py-1.5 text-[12.5px] font-semibold text-[#0A0F0D] hover:bg-[#22C55E] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingId === activeNode.id ? 'animate-spin' : ''}`} />
                <span>{syncingId === activeNode.id ? 'Syncing...' : 'Sync Node'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
