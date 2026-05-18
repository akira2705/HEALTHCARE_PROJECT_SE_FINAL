"use client";

/* eslint-disable react-hooks/exhaustive-deps */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

// ─── Types ───────────────────────────────────────────────────────────────────

type User       = { role: string };
type ModuleRow  = [string, number];
type DependencyRow = [string, string];
type Risk       = "LOW" | "MEDIUM" | "HIGH";
type SysStatus  = "HEALTHY" | "DEGRADED" | "CRITICAL";
type HistoryRow = [string, string, Risk, string, number, string, number];
type ImpactResult = {
  impacted:    string[];
  risk:        Risk;
  probability: number;
  decision:    string;
  complexity:  number;
};

// ─── Constants ───────────────────────────────────────────────────────────────

const API_URL = "http://127.0.0.1:8000";

const RISK_COLORS: Record<Risk, string> = {
  LOW:    "#34d399",
  MEDIUM: "#fbbf24",
  HIGH:   "#fb7185",
};

const STATUS_META: Record<SysStatus, { color: string; bg: string; dot: string; label: string }> = {
  HEALTHY:  { color: "text-emerald-300", bg: "bg-emerald-300/10 border-emerald-300/30", dot: "bg-emerald-400", label: "System Healthy"  },
  DEGRADED: { color: "text-amber-300",   bg: "bg-amber-300/10 border-amber-300/30",     dot: "bg-amber-400",   label: "System Degraded" },
  CRITICAL: { color: "text-rose-300",    bg: "bg-rose-300/10 border-rose-300/30",       dot: "bg-rose-400",    label: "System Critical" },
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function fetchJson(path: string) {
  const controller = new AbortController();
  const timeout    = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${API_URL}${path}`, { signal: controller.signal });
    if (!res.ok) throw new Error(`Request failed: ${path}`);
    return res.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

function getUser(): User | null {
  if (typeof window === "undefined") return null;
  const hasCookie = document.cookie.split(";").some((c) => c.trim() === "healthcare_user=admin");
  const saved     = localStorage.getItem("user");
  if (!saved) return hasCookie ? { role: "admin" } : null;
  try {
    const u = JSON.parse(saved) as User;
    if (u.role !== "admin" && u.role !== "patient") {
      localStorage.removeItem("user");
      return hasCookie ? { role: "admin" } : null;
    }
    return u;
  } catch {
    localStorage.removeItem("user");
    return hasCookie ? { role: "admin" } : null;
  }
}

// ─── useCountUp ──────────────────────────────────────────────────────────────

function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const prev              = useRef(0);
  useEffect(() => {
    const start   = prev.current;
    const diff    = target - start;
    const startTs = performance.now();
    let   raf     = 0;
    function step(now: number) {
      const p = Math.min((now - startTs) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(start + diff * eased));
      if (p < 1) raf = requestAnimationFrame(step);
      else prev.current = target;
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

// ─── BootScreen ──────────────────────────────────────────────────────────────

function BootScreen() {
  const [phase, setPhase] = useState(0);
  const steps = [
    "Connecting to backend...",
    "Loading module registry...",
    "Calibrating risk engine...",
    "Rendering impact console...",
  ];
  useEffect(() => {
    let i = 0;
    const id = setInterval(() => {
      i++;
      setPhase(i);
      if (i >= steps.length - 1) clearInterval(id);
    }, 500);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-[#061018]">
      <div className="fixed inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(34,211,238,.12),transparent_60%)]" />

      {/* Animated EKG line */}
      <svg className="mb-8 w-64 opacity-60" viewBox="0 0 260 60" fill="none">
        <path
          className="animate-ekg"
          d="M0 30 L40 30 L55 10 L65 50 L75 18 L85 42 L95 30 L140 30 L155 10 L165 50 L175 18 L185 42 L195 30 L260 30"
          stroke="#22d3ee"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="900"
          strokeDashoffset="900"
        />
      </svg>

      {/* Logo */}
      <div className="relative mb-6">
        <div className="absolute inset-0 animate-ping rounded-full bg-cyan-400/20" />
        <div className="animate-heartbeat relative grid h-20 w-20 place-items-center rounded-full bg-cyan-400/15 font-black text-cyan-100 ring-1 ring-cyan-300/40 text-2xl">
          HC
        </div>
      </div>

      <h1 className="text-2xl font-bold tracking-tight">Healthcare Impact Platform</h1>
      <p className="mt-1 text-sm text-white/40">Change Impact Intelligence Engine</p>

      <p className="mt-6 h-5 text-sm text-cyan-300/70 transition-all duration-300">
        {steps[phase]}
      </p>

      {/* Progress bar */}
      <div className="mt-4 h-1 w-64 overflow-hidden rounded-full bg-white/10">
        <div
          className="animate-boot-bar h-full rounded-full"
          style={{ background: "linear-gradient(90deg,#22d3ee,#3b82f6)" }}
        />
      </div>

      <div className="mt-6 flex gap-2">
        {steps.map((_, i) => (
          <span
            key={i}
            className={`h-1.5 w-1.5 rounded-full transition-all duration-300 ${
              i <= phase ? "bg-cyan-400" : "bg-white/20"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ─── RiskGauge ───────────────────────────────────────────────────────────────

function RiskGauge({ score, label }: { score: number; label: string }) {
  const r       = 72;
  const circ    = Math.PI * r; // half circle
  const clamped = Math.max(0, Math.min(100, score));
  const offset  = circ - (clamped / 100) * circ;

  const color =
    clamped >= 70 ? "#fb7185" :
    clamped >= 40 ? "#fbbf24" :
                    "#34d399";

  return (
    <div className="flex flex-col items-center">
      <svg width="180" height="100" viewBox="0 0 180 100">
        <defs>
          <linearGradient id="gauge-track" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%"   stopColor="#34d399" />
            <stop offset="50%"  stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#fb7185" />
          </linearGradient>
        </defs>
        {/* Track */}
        <path
          d="M 14 90 A 76 76 0 0 1 166 90"
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        {/* Fill */}
        <path
          d="M 14 90 A 76 76 0 0 1 166 90"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.4,0,.2,1), stroke 0.5s" }}
          filter="url(#gauge-glow)"
        />
        <defs>
          <filter id="gauge-glow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        {/* Score */}
        <text x="90" y="78" textAnchor="middle" fill="white" fontSize="22" fontWeight="900">
          {clamped}
        </text>
        <text x="90" y="94" textAnchor="middle" fill="rgba(255,255,255,0.4)" fontSize="10">
          RISK SCORE
        </text>
        {/* Min / Max labels */}
        <text x="10"  y="100" fill="rgba(255,255,255,0.3)" fontSize="9">LOW</text>
        <text x="148" y="100" fill="rgba(255,255,255,0.3)" fontSize="9">HIGH</text>
      </svg>
      <p className="mt-1 text-xs text-white/40">{label}</p>
    </div>
  );
}

// ─── ActivityTicker ──────────────────────────────────────────────────────────

function ActivityTicker({ events }: { events: HistoryRow[] }) {
  const recent = events.slice(-30);
  if (recent.length === 0) return null;
  // duplicate for seamless loop
  const items = [...recent, ...recent];
  return (
    <div className="overflow-hidden border-b border-white/10 bg-black/30 py-2">
      <div className="flex animate-ticker gap-4 whitespace-nowrap" style={{ width: "max-content" }}>
        {items.map((row, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-2 rounded-md px-3 py-1 text-xs font-medium"
            style={{
              color: RISK_COLORS[row[2]],
              backgroundColor: `${RISK_COLORS[row[2]]}18`,
              border: `1px solid ${RISK_COLORS[row[2]]}33`,
            }}
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: RISK_COLORS[row[2]] }} />
            {row[0]}
            <span className="text-white/30">·</span>
            {row[2]}
            <span className="text-white/30">·</span>
            {row[3]}
            <span className="text-white/25 text-[10px]">{row[5].slice(11, 16)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ─── ModuleHealthCard ────────────────────────────────────────────────────────

function ModuleHealthCard({
  name,
  criticality,
  history,
}: {
  name:        string;
  criticality: number;
  history:     HistoryRow[];
}) {
  const mine    = history.filter((r) => r[0] === name);
  const total   = mine.length;
  const high    = mine.filter((r) => r[2] === "HIGH").length;
  const safe    = mine.filter((r) => r[3] === "SAFE TO DEPLOY").length;
  const safePct = total === 0 ? 100 : Math.round((safe / total) * 100);
  const latest  = mine[mine.length - 1];
  const risk    = latest ? latest[2] : ("LOW" as Risk);
  const avgComp = total === 0 ? 0 : mine.reduce((s, r) => s + Number(r[6] || 0), 0) / total;

  const statusColor =
    high / Math.max(total, 1) > 0.4 ? "#fb7185" :
    high / Math.max(total, 1) > 0.2 ? "#fbbf24" :
                                       "#34d399";

  return (
    <div
      className="rounded-xl border bg-white/[0.04] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-white/20"
      style={{ borderColor: `${statusColor}40` }}
    >
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="font-bold text-sm">{name}</p>
          <p className="text-xs text-white/40 mt-0.5">Criticality {criticality}/5</p>
        </div>
        <span
          className="rounded-md px-2 py-0.5 text-xs font-bold"
          style={{ color: RISK_COLORS[risk], backgroundColor: `${RISK_COLORS[risk]}22` }}
        >
          {risk}
        </span>
      </div>

      {/* Criticality bar */}
      <div className="mt-3">
        <div className="flex justify-between text-[10px] text-white/30 mb-1">
          <span>Criticality</span>
          <span>{criticality}/5</span>
        </div>
        <div className="h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${(criticality / 5) * 100}%`, backgroundColor: criticality >= 4 ? "#fb7185" : "#22d3ee" }}
          />
        </div>
      </div>

      {/* Safe deploy bar */}
      <div className="mt-2">
        <div className="flex justify-between text-[10px] text-white/30 mb-1">
          <span>Safe deploys</span>
          <span>{safePct}%</span>
        </div>
        <div className="h-1 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${safePct}%`, backgroundColor: safePct > 60 ? "#34d399" : safePct > 30 ? "#fbbf24" : "#fb7185" }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="mt-3 grid grid-cols-3 gap-1 text-center">
        <div className="rounded-lg bg-white/5 py-1.5">
          <p className="text-xs font-bold">{total}</p>
          <p className="text-[9px] text-white/35">events</p>
        </div>
        <div className="rounded-lg bg-white/5 py-1.5">
          <p className="text-xs font-bold text-rose-300">{high}</p>
          <p className="text-[9px] text-white/35">high risk</p>
        </div>
        <div className="rounded-lg bg-white/5 py-1.5">
          <p className="text-xs font-bold text-cyan-300">{avgComp.toFixed(1)}</p>
          <p className="text-[9px] text-white/35">avg cmplx</p>
        </div>
      </div>
    </div>
  );
}

// ─── Panel ───────────────────────────────────────────────────────────────────

function Panel({ children, className = "", id }: { children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section
      id={id}
      className={`rounded-xl border border-white/10 bg-white/[0.055] shadow-2xl shadow-black/20 backdrop-blur-xl ${className}`}
    >
      {children}
    </section>
  );
}

// ─── KpiCard ─────────────────────────────────────────────────────────────────

function KpiCard({
  label, value, helper, trend, accentColor,
}: {
  label:       string;
  value:       string | number;
  helper:      string;
  trend?:      "up" | "down" | "neutral";
  accentColor?: string;
}) {
  return (
    <Panel className="p-5 transition duration-300 hover:-translate-y-1 hover:border-cyan-300/40">
      <div className="flex items-start justify-between">
        <p className="text-sm text-white/55">{label}</p>
        {trend && trend !== "neutral" && (
          <span className={`text-xs font-bold ${trend === "up" ? "text-rose-300" : "text-emerald-300"}`}>
            {trend === "up" ? "▲" : "▼"}
          </span>
        )}
      </div>
      <p
        className="mt-2 text-4xl font-black"
        style={accentColor ? { color: accentColor } : undefined}
      >
        {value}
      </p>
      <p className="mt-2 text-sm text-cyan-100/60">{helper}</p>
    </Panel>
  );
}

// ─── MiniValue ───────────────────────────────────────────────────────────────

function MiniValue({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-3">
      <p className="text-xs text-white/45">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}

// ─── DependencyGraph ─────────────────────────────────────────────────────────

function DependencyGraph({
  modules, dependencies, impacted, highRiskModules,
}: {
  modules:         ModuleRow[];
  dependencies:    DependencyRow[];
  impacted:        Set<string>;
  highRiskModules: Set<string>;
}) {
  const width  = 760;
  const height = 360;
  const cx     = width / 2;
  const cy     = height / 2;
  const radius = 118;

  const positions = new Map(
    modules.map(([name], index) => {
      const angle = (Math.PI * 2 * index) / Math.max(modules.length, 1) - Math.PI / 2;
      return [name, { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius }] as const;
    })
  );

  return (
    <div className="mt-5 overflow-hidden rounded-lg border border-white/10 bg-black/20">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[360px] w-full">
        <defs>
          <filter id="node-glow">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="crit-glow">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* Edges */}
        {dependencies.map(([module, dependsOn], i) => {
          const from   = positions.get(dependsOn);
          const to     = positions.get(module);
          const active = impacted.has(module) || impacted.has(dependsOn);
          if (!from || !to) return null;
          return (
            <line
              key={`${module}-${dependsOn}-${i}`}
              x1={from.x} y1={from.y}
              x2={to.x}   y2={to.y}
              stroke={active ? "#22d3ee" : "rgba(255,255,255,.14)"}
              strokeWidth={active ? 2.5 : 1.5}
              filter={active ? "url(#node-glow)" : undefined}
            />
          );
        })}

        {/* Nodes */}
        {modules.map(([name, crit]) => {
          const pos     = positions.get(name);
          const active  = impacted.has(name);
          const isHigh  = highRiskModules.has(name);
          if (!pos) return null;
          const nodeColor = active ? "rgba(34,211,238,.28)" : isHigh ? "rgba(251,113,133,.18)" : "rgba(255,255,255,.07)";
          const ringColor = active ? "#22d3ee" : isHigh ? "#fb7185" : crit >= 4 ? "#fb7185" : "#67e8f9";
          return (
            <g key={name}>
              {/* Pulse ring for high-risk nodes */}
              {isHigh && !active && (
                <circle cx={pos.x} cy={pos.y} r={34} fill="none" stroke="#fb7185" strokeWidth="1" opacity="0.4">
                  <animate attributeName="r"  values="28;40;28" dur="2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.5;0;0.5" dur="2s" repeatCount="indefinite" />
                </circle>
              )}
              <circle
                cx={pos.x} cy={pos.y}
                r={active ? 31 : 25}
                fill={nodeColor}
                stroke={ringColor}
                strokeWidth={active ? 3 : 1.5}
                filter={active || isHigh ? "url(#node-glow)" : undefined}
                style={{ transition: "r 0.3s, fill 0.3s" }}
              />
              <text x={pos.x} y={pos.y + 4} textAnchor="middle" className="fill-white text-[11px] font-semibold">
                {name.length > 11 ? `${name.slice(0, 10)}…` : name}
              </text>
            </g>
          );
        })}

        {modules.length === 0 && (
          <text x={cx} y={cy} textAnchor="middle" className="fill-white/50 text-sm">
            Add modules to build the dependency graph
          </text>
        )}
      </svg>
    </div>
  );
}

// ─── Main Dashboard ──────────────────────────────────────────────────────────

export default function AdvancedDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [history,      setHistory]      = useState<HistoryRow[]>([]);
  const [modules,      setModules]      = useState<ModuleRow[]>([]);
  const [dependencies, setDependencies] = useState<DependencyRow[]>([]);
  const [selectedModule, setSelectedModule] = useState("");
  const [impact,       setImpact]       = useState<ImpactResult | null>(null);
  const [query,        setQuery]        = useState("");
  const [riskFilter,   setRiskFilter]   = useState("ALL");
  const [autoRefresh,  setAutoRefresh]  = useState(true);
  const [chartsReady,  setChartsReady]  = useState(false);
  const [bootDone,     setBootDone]     = useState(false);
  const [loading,      setLoading]      = useState(true);
  const [loadError,    setLoadError]    = useState("");
  const [busy,         setBusy]         = useState(false);
  const [toast,        setToast]        = useState<{ msg: string; risk?: Risk }>({ msg: "" });
  const [moduleName,   setModuleName]   = useState("");
  const [criticality,  setCriticality]  = useState(3);
  const [codeModule,   setCodeModule]   = useState("");
  const [codeText,     setCodeText]     = useState("");
  const [mounted, setMounted] = useState(false);
  const lastHighRisk = useRef("");

  // Defer isAdmin to client-only to prevent SSR/hydration mismatch
  const isAdmin = mounted && user?.role === "admin";

  // ── Derived stats ────────────────────────────────────────────────────────

  const sortedHistory = useMemo(
    () => [...history].sort((a, b) => new Date(b[5]).getTime() - new Date(a[5]).getTime()),
    [history]
  );

  const filteredHistory = useMemo(
    () =>
      sortedHistory.filter((row) => {
        const body = `${row[0]} ${row[1]} ${row[3]}`.toLowerCase();
        return body.includes(query.toLowerCase()) && (riskFilter === "ALL" || row[2] === riskFilter);
      }),
    [query, riskFilter, sortedHistory]
  );

  const trendData = useMemo(
    () =>
      [...history].slice(-18).map((row) => ({
        time:        row[5].slice(11, 16),
        complexity:  Number(row[6] || 0),
        probability: Math.round(Number(row[4] || 0) * 100),
      })),
    [history]
  );

  const riskData = useMemo(
    () =>
      (["LOW", "MEDIUM", "HIGH"] as Risk[]).map((risk) => ({
        name:  risk,
        value: history.filter((r) => r[2] === risk).length,
      })),
    [history]
  );

  const moduleStats = useMemo(
    () =>
      modules.map(([name]) => ({
        name,
        low:    history.filter((r) => r[0] === name && r[2] === "LOW").length,
        medium: history.filter((r) => r[0] === name && r[2] === "MEDIUM").length,
        high:   history.filter((r) => r[0] === name && r[2] === "HIGH").length,
      })),
    [history, modules]
  );

  const safeDeploy      = history.filter((r) => r[3] === "SAFE TO DEPLOY").length;
  const blockCount      = history.filter((r) => r[3] === "BLOCK DEPLOYMENT").length;
  const criticalSystems = modules.filter((r) => r[1] >= 4).length;
  const avgComplexity   =
    history.length === 0
      ? 0
      : history.reduce((s, r) => s + Number(r[6] || 0), 0) / history.length;
  const stability       = history.length === 0 ? 100 : Math.round((safeDeploy / history.length) * 100);

  // Risk score 0–100: weighted by HIGH% and avg complexity
  const recent20        = history.slice(-20);
  const highRatio       = recent20.length === 0 ? 0 : recent20.filter((r) => r[2] === "HIGH").length / recent20.length;
  const riskScore       = Math.round(Math.min(100, highRatio * 80 + (avgComplexity / 20) * 20));

  const systemStatus: SysStatus = highRatio > 0.4 ? "CRITICAL" : highRatio > 0.2 ? "DEGRADED" : "HEALTHY";

  // Set of modules that had HIGH in their last event
  const highRiskModules = useMemo(() => {
    const s = new Set<string>();
    for (const [name] of modules) {
      const last = [...history].reverse().find((r) => r[0] === name);
      if (last && last[2] === "HIGH") s.add(name);
    }
    return s;
  }, [history, modules]);

  const impactedSet = useMemo(
    () => new Set([impact ? selectedModule : "", ...(impact?.impacted ?? [])]),
    [impact, selectedModule]
  );

  // Animated KPI values
  const animModules    = useCountUp(modules.length);
  const animCritical   = useCountUp(criticalSystems);
  const animStability  = useCountUp(stability);
  const animBlock      = useCountUp(blockCount);
  const animEvents     = useCountUp(history.length);
  const animRiskScore  = useCountUp(riskScore);

  // ── Data loading ─────────────────────────────────────────────────────────

  async function loadData(showLoader = false) {
    if (showLoader) setLoading(true);
    setLoadError("");
    try {
      const [h, m, d] = await Promise.all([
        fetchJson("/history"),
        fetchJson("/modules"),
        fetchJson("/dependencies"),
      ]);
      const nextHistory = Array.isArray(h.history) ? h.history : [];
      const nextModules = Array.isArray(m.modules) ? m.modules : [];

      setHistory(nextHistory);
      setModules(nextModules);
      setDependencies(Array.isArray(d.dependencies) ? d.dependencies : []);

      if (!selectedModule && nextModules.length > 0) setSelectedModule(nextModules[0][0]);

      const latestHigh = [...nextHistory].reverse().find((r) => r[2] === "HIGH");
      const key        = latestHigh ? `${latestHigh[0]}-${latestHigh[5]}` : "";
      if (key && key !== lastHighRisk.current) {
        lastHighRisk.current = key;
        setToast({ msg: `High-risk event detected in ${latestHigh?.[0]}`, risk: "HIGH" });
      }
    } catch {
      setLoadError("Backend is not responding on port 8000. Start FastAPI, then press Refresh now.");
      setToast({ msg: "Backend not reachable on port 8000" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!mounted) return;
    if (!user) { window.location.href = "/"; return; }
    const t = window.setTimeout(() => loadData(true), 0);
    return () => window.clearTimeout(t);
  }, [mounted, user]);

  useEffect(() => {
    if (!autoRefresh || !user) return;
    const id = window.setInterval(() => loadData(), 5000);
    return () => window.clearInterval(id);
  }, [autoRefresh, user, selectedModule]);

  useEffect(() => {
    if (!toast.msg) return;
    const t = window.setTimeout(() => setToast({ msg: "" }), 4500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const t = window.setTimeout(() => setChartsReady(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    setUser(getUser());
    setMounted(true);
    const t = window.setTimeout(() => setBootDone(true), 2400);
    return () => window.clearTimeout(t);
  }, []);

  // ── Actions ──────────────────────────────────────────────────────────────

  async function analyze() {
    if (!selectedModule) { setToast({ msg: "Select a module first" }); return; }
    setBusy(true);
    try {
      const data = await fetchJson(`/impact/${selectedModule}`);
      setImpact(data);
      setToast({ msg: `${selectedModule}: ${data.risk} risk — ${data.decision}`, risk: data.risk });
      await loadData();
    } catch {
      setToast({ msg: "Impact analysis failed" });
    } finally {
      setBusy(false);
    }
  }

  async function addModule() {
    if (!moduleName.trim()) return;
    setBusy(true);
    try {
      await fetch(`${API_URL}/add_module?name=${encodeURIComponent(moduleName)}&criticality=${criticality}`, { method: "POST" });
      setToast({ msg: `${moduleName} added to registry` });
      setModuleName("");
      await loadData();
    } catch {
      setToast({ msg: "Module creation failed" });
    } finally {
      setBusy(false);
    }
  }

  async function removeModule(name: string) {
    setBusy(true);
    try {
      await fetch(`${API_URL}/delete_module/${encodeURIComponent(name)}`, { method: "DELETE" });
      setToast({ msg: `${name} removed` });
      await loadData();
    } catch {
      setToast({ msg: "Module delete failed" });
    } finally {
      setBusy(false);
    }
  }

  function analyzeCode() {
    if (!codeModule || !codeText.trim()) {
      setToast({ msg: "Select a module and paste some code first" });
      return;
    }
    sessionStorage.setItem("hc_analyze_module", codeModule);
    sessionStorage.setItem("hc_analyze_code", codeText);
    router.push("/dashboard/advanced/analyze");
  }

  function logout() {
    localStorage.removeItem("user");
    document.cookie = "healthcare_user=; Max-Age=0; path=/";
    window.location.href = "/";
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const statusMeta = STATUS_META[systemStatus];

  return (
    <main className="min-h-screen bg-[#061018] text-white">
      {/* Boot screen */}
      {!bootDone && <BootScreen />}

      {/* Background */}
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_15%_10%,rgba(45,212,191,.18),transparent_28%),radial-gradient(circle_at_88%_6%,rgba(59,130,246,.16),transparent_30%),linear-gradient(135deg,#061018,#0b2029_48%,#0e3038)]" />

      {/* Toast */}
      {toast.msg && (
        <div
          className="animate-fade-slide fixed right-4 top-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-lg border p-4 shadow-2xl backdrop-blur-xl"
          style={
            toast.risk
              ? { borderColor: `${RISK_COLORS[toast.risk]}55`, backgroundColor: "#0a1b25ee" }
              : { borderColor: "rgba(34,211,238,.3)", backgroundColor: "#0a1b25ee" }
          }
        >
          <div className="flex items-center gap-2">
            {toast.risk && (
              <span
                className="h-2 w-2 rounded-full animate-pulse"
                style={{ backgroundColor: RISK_COLORS[toast.risk] }}
              />
            )}
            <p className="text-sm font-semibold text-cyan-200">Live notification</p>
          </div>
          <p className="mt-1 text-sm text-white/80">{toast.msg}</p>
        </div>
      )}

      <div className="grid min-h-screen lg:grid-cols-[270px_1fr]">
        {/* ── Sidebar ─────────────────────────────────────────────────────── */}
        <aside className="border-b border-white/10 bg-white/[0.045] p-5 backdrop-blur-2xl lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-cyan-400/15 font-black text-cyan-100 ring-1 ring-cyan-300/30 text-sm">
              HC
            </div>
            <div>
              <p className="text-sm text-white/50">Healthcare Platform</p>
              <h1 className="text-lg font-bold">Impact Command</h1>
            </div>
          </div>

          {/* System Status Badge */}
          {!loading && (
            <div className={`mt-5 flex items-center gap-2 rounded-lg border px-3 py-2.5 ${statusMeta.bg}`}>
              <span className={`h-2 w-2 rounded-full animate-pulse ${statusMeta.dot}`} />
              <span className={`text-sm font-semibold ${statusMeta.color}`}>{statusMeta.label}</span>
            </div>
          )}

          <nav className="mt-5 grid gap-1 text-sm">
            {[
              { label: "Overview",          href: "#overview"          },
              { label: "Risk Analytics",    href: "#risk-analytics"    },
              { label: "Module Health",     href: "#module-health"     },
              { label: "Dependency Graph",  href: "#dependency-graph"  },
              { label: "Events",            href: "#events"            },
            ].map((item) => (
              <a
                key={item.label}
                href={item.href}
                className="rounded-lg px-3 py-2.5 text-white/70 transition hover:bg-cyan-300/10 hover:text-cyan-100"
              >
                {item.label}
              </a>
            ))}
            {isAdmin && (
              <a href="#admin-controls" className="rounded-lg bg-emerald-300/10 px-3 py-2.5 text-emerald-100">
                Admin Controls
              </a>
            )}
          </nav>

          {/* Session box */}
          <div className="mt-5 rounded-lg border border-white/10 bg-black/20 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40">Session</p>
            <p className="mt-2 text-sm">
              Role: <span className="font-semibold text-cyan-200">{user?.role}</span>
            </p>
            <div className="mt-2 space-y-1 text-xs text-white/40">
              <p>Events: <span className="text-white/70 font-medium">{history.length}</span></p>
              <p>Modules: <span className="text-white/70 font-medium">{modules.length}</span></p>
              <p>Block deployments: <span className="text-rose-300 font-medium">{blockCount}</span></p>
            </div>
            <p className="mt-3 flex items-center gap-2 text-xs text-emerald-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
              {autoRefresh ? "Auto-refresh active" : "Auto-refresh paused"}
            </p>
            <a
              href="/dashboard"
              className="mt-4 block rounded-lg border border-white/10 px-3 py-2 text-center text-sm text-white/70 transition hover:border-cyan-300/30 hover:text-cyan-100"
            >
              Standard Dashboard
            </a>
            <button
              onClick={logout}
              className="mt-2 w-full rounded-lg border border-white/10 px-3 py-2 text-sm text-white/70 transition hover:text-rose-200"
            >
              Logout
            </button>
          </div>
        </aside>

        {/* ── Main content ─────────────────────────────────────────────────── */}
        <div className="min-w-0">

          {/* Header */}
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#061018]/80 px-5 py-4 backdrop-blur-xl lg:px-8">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <p className="text-sm font-medium text-cyan-200">Real-time healthcare infrastructure monitoring</p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight">Advanced Change Impact Console</h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setAutoRefresh((v) => !v)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    autoRefresh ? "bg-emerald-300 text-[#061018]" : "border border-white/10 text-white/70"
                  }`}
                >
                  {autoRefresh ? "Live refresh on" : "Refresh paused"}
                </button>
                <button
                  onClick={() => loadData(true)}
                  className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-[#061018] transition hover:bg-cyan-200"
                >
                  Refresh now
                </button>
              </div>
            </div>
          </header>

          {/* Activity Ticker */}
          {sortedHistory.length > 0 && <ActivityTicker events={sortedHistory} />}

          <section className="space-y-6 px-5 py-6 lg:px-8" id="overview">

            {/* Error banner */}
            {loadError && (
              <div className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100">
                {loadError}
              </div>
            )}

            {!loading && !loadError && modules.length === 0 && (
              <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm text-cyan-100">
                No modules registered yet. Login as admin and use Admin Controls to add modules.
              </div>
            )}

            {/* KPI row — 6 cards */}
            <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
              {loading ? (
                Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-32 animate-pulse rounded-xl bg-white/10" />
                ))
              ) : (
                <>
                  <KpiCard label="Total Modules"    value={animModules}                helper="Connected services"     trend="neutral" />
                  <KpiCard label="Critical Systems"  value={animCritical}               helper="Criticality 4+"         trend={criticalSystems > 2 ? "up" : "neutral"} />
                  <KpiCard label="Avg Complexity"    value={avgComplexity.toFixed(1)}   helper="Across all events"      trend={avgComplexity > 8 ? "up" : "neutral"} accentColor={avgComplexity > 8 ? "#fb7185" : avgComplexity > 4 ? "#fbbf24" : undefined} />
                  <KpiCard label="Stability Score"   value={`${animStability}%`}        helper="Safe deploy ratio"      trend={stability < 40 ? "up" : "neutral"} accentColor={stability > 60 ? "#34d399" : stability > 30 ? "#fbbf24" : "#fb7185"} />
                  <KpiCard label="Blocked Deploys"   value={animBlock}                  helper="Block deployment events" trend={blockCount > 0 ? "up" : "neutral"} accentColor={blockCount > 0 ? "#fb7185" : undefined} />
                  <KpiCard label="Risk Score"        value={animRiskScore}              helper="Live system risk 0–100" trend={riskScore > 50 ? "up" : "neutral"} accentColor={riskScore > 60 ? "#fb7185" : riskScore > 35 ? "#fbbf24" : "#34d399"} />
                </>
              )}
            </div>

            {/* Risk Trend + Gauge + Distribution */}
            <div className="grid gap-6 xl:grid-cols-[1.4fr_.55fr_.55fr]" id="risk-analytics">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Risk Trend</h3>
                <p className="text-sm text-white/50">Complexity and probability over recent events</p>
                <div className="mt-4 h-72">
                  {chartsReady ? (
                    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                      <AreaChart data={trendData}>
                        <defs>
                          <linearGradient id="gComplexity" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%"  stopColor="#22d3ee" stopOpacity={0.5} />
                            <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="rgba(255,255,255,.06)" />
                        <XAxis dataKey="time" stroke="rgba(255,255,255,.35)" tick={{ fontSize: 11 }} />
                        <YAxis stroke="rgba(255,255,255,.35)" tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ background: "#07111c", border: "1px solid rgba(255,255,255,.14)", borderRadius: 8 }} />
                        <Area dataKey="complexity"  fill="url(#gComplexity)"          stroke="#22d3ee" strokeWidth={3} name="Complexity" />
                        <Area dataKey="probability" fill="rgba(251,113,133,.08)"      stroke="#fb7185" strokeWidth={2} name="Probability %" />
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full animate-pulse rounded-lg bg-white/10" />
                  )}
                </div>
              </Panel>

              {/* Risk Gauge */}
              <Panel className="p-5 flex flex-col items-center justify-center">
                <h3 className="text-lg font-bold self-start">System Risk</h3>
                <p className="text-xs text-white/40 self-start mb-2">Live aggregate score</p>
                {loading ? (
                  <div className="h-40 w-40 animate-pulse rounded-full bg-white/10" />
                ) : (
                  <RiskGauge score={riskScore} label={systemStatus} />
                )}
                <div className="mt-3 grid grid-cols-3 gap-1 w-full text-center text-[10px] text-white/40">
                  {(["LOW", "MEDIUM", "HIGH"] as Risk[]).map((r) => (
                    <div key={r} className="rounded-md py-1" style={{ backgroundColor: `${RISK_COLORS[r]}18` }}>
                      <span style={{ color: RISK_COLORS[r] }}>{r}</span>
                      <br />
                      {history.filter((row) => row[2] === r).length}
                    </div>
                  ))}
                </div>
              </Panel>

              {/* Risk Distribution pie */}
              <Panel className="p-5">
                <h3 className="text-lg font-bold">Distribution</h3>
                <p className="text-xs text-white/40 mb-2">Event severity mix</p>
                <div className="h-52">
                  {chartsReady ? (
                    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                      <PieChart>
                        <Pie data={riskData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={82} paddingAngle={4}>
                          {riskData.map((entry) => (
                            <Cell key={entry.name} fill={RISK_COLORS[entry.name as Risk]} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ background: "#07111c", border: "1px solid rgba(255,255,255,.14)", borderRadius: 8 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full animate-pulse rounded-lg bg-white/10" />
                  )}
                </div>
                {/* Legend */}
                <div className="mt-2 space-y-1">
                  {riskData.map((d) => (
                    <div key={d.name} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: RISK_COLORS[d.name as Risk] }} />
                        <span className="text-white/60">{d.name}</span>
                      </div>
                      <span className="font-bold">{d.value}</span>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>

            {/* Module Health Grid */}
            {!loading && modules.length > 0 && (
              <div id="module-health">
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-xl font-bold">Module Health</h3>
                    <p className="text-sm text-white/50">Per-module risk status, criticality and deploy readiness</p>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-white/40">
                    <span className="h-2 w-2 rounded-full bg-rose-400 animate-pulse" />
                    pulsing = last event was HIGH
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {modules.map(([name, crit]) => (
                    <ModuleHealthCard key={name} name={name} criticality={crit} history={history} />
                  ))}
                </div>
              </div>
            )}

            {/* Deployment Statistics + Dependency Graph */}
            <div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Deployment Statistics</h3>
                <p className="text-sm text-white/50">Module-wise risk event breakdown</p>
                <div className="mt-4 h-80">
                  {chartsReady ? (
                    <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                      <BarChart data={moduleStats}>
                        <CartesianGrid stroke="rgba(255,255,255,.06)" />
                        <XAxis dataKey="name" stroke="rgba(255,255,255,.35)" tick={{ fontSize: 11 }} />
                        <YAxis stroke="rgba(255,255,255,.35)" tick={{ fontSize: 11 }} />
                        <Tooltip contentStyle={{ background: "#07111c", border: "1px solid rgba(255,255,255,.14)", borderRadius: 8 }} />
                        <Bar dataKey="low"    stackId="a" fill="#34d399" name="Low"    />
                        <Bar dataKey="medium" stackId="a" fill="#fbbf24" name="Medium" />
                        <Bar dataKey="high"   stackId="a" fill="#fb7185" name="High"   radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-full animate-pulse rounded-lg bg-white/10" />
                  )}
                </div>

                {/* Deployment readiness bars */}
                <div className="mt-4 space-y-2">
                  <p className="text-xs uppercase tracking-wide text-white/30 mb-2">Deployment Readiness</p>
                  {moduleStats.map((m) => {
                    const total   = m.low + m.medium + m.high;
                    const safePct = total === 0 ? 100 : Math.round((m.low / total) * 100);
                    return (
                      <div key={m.name}>
                        <div className="flex justify-between text-xs text-white/40 mb-0.5">
                          <span>{m.name}</span>
                          <span>{safePct}% ready</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${safePct}%`,
                              backgroundColor: safePct > 60 ? "#34d399" : safePct > 30 ? "#fbbf24" : "#fb7185",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Panel>

              <Panel className="p-5" id="dependency-graph">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xl font-bold">Dependency Graph</h3>
                    <p className="text-sm text-white/50">Impacted services highlight after analysis</p>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={selectedModule}
                      onChange={(e) => setSelectedModule(e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm"
                    >
                      {modules.map(([name]) => <option key={name}>{name}</option>)}
                    </select>
                    <button
                      onClick={analyze}
                      disabled={busy}
                      className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60"
                    >
                      {busy ? "…" : "Analyze"}
                    </button>
                  </div>
                </div>
                <DependencyGraph
                  modules={modules}
                  dependencies={dependencies}
                  impacted={impactedSet}
                  highRiskModules={highRiskModules}
                />
              </Panel>
            </div>

            {/* Impact Analysis + Event Intelligence */}
            <div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Impact Analysis</h3>
                {impact ? (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      <MiniValue label="Risk"       value={impact.risk} />
                      <MiniValue label="Confidence" value={`${Math.round(impact.probability * 100)}%`} />
                      <MiniValue label="Complexity" value={impact.complexity} />
                    </div>
                    <p
                      className="rounded-lg p-4 text-sm font-semibold"
                      style={{
                        backgroundColor: `${RISK_COLORS[impact.risk]}18`,
                        color:            RISK_COLORS[impact.risk],
                        border:          `1px solid ${RISK_COLORS[impact.risk]}33`,
                      }}
                    >
                      {impact.decision}
                    </p>
                    <div>
                      <p className="mb-2 text-xs text-white/40 uppercase tracking-wide">Blast Radius</p>
                      <div className="flex flex-wrap gap-2">
                        {impact.impacted.length === 0 ? (
                          <span className="rounded-md bg-white/10 px-2 py-1 text-xs text-white/50">No downstream impact</span>
                        ) : (
                          impact.impacted.map((name) => (
                            <span key={name} className="rounded-md bg-rose-300/15 px-2 py-1 text-xs text-rose-100 border border-rose-300/20">
                              {name}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                    {/* Blast radius bar */}
                    <div>
                      <div className="flex justify-between text-xs text-white/40 mb-1">
                        <span>Blast radius</span>
                        <span>{impact.impacted.length} / {modules.length} modules</span>
                      </div>
                      <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-700"
                          style={{
                            width: modules.length === 0 ? "0%" : `${(impact.impacted.length / modules.length) * 100}%`,
                            backgroundColor: RISK_COLORS[impact.risk],
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <p className="text-sm text-white/55">
                      Select a module and run Analyze to inspect blast radius, risk confidence, complexity, and deployment decision.
                    </p>
                    <div className="rounded-lg border border-white/10 bg-white/5 p-4 space-y-2">
                      <p className="text-xs text-white/30 uppercase tracking-wide">Quick stats</p>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div><span className="text-white/40">Total events:</span> <span className="font-bold">{history.length}</span></div>
                        <div><span className="text-white/40">High risk:</span> <span className="font-bold text-rose-300">{history.filter((r) => r[2] === "HIGH").length}</span></div>
                        <div><span className="text-white/40">Safe deploys:</span> <span className="font-bold text-emerald-300">{safeDeploy}</span></div>
                        <div><span className="text-white/40">Blocked:</span> <span className="font-bold text-rose-300">{blockCount}</span></div>
                      </div>
                    </div>
                  </div>
                )}
              </Panel>

              <Panel className="p-5" id="events">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="text-xl font-bold">Event Intelligence</h3>
                    <p className="text-sm text-white/50">Search and filter recent change events</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search events…"
                      className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm outline-none focus:border-cyan-300"
                    />
                    <select
                      value={riskFilter}
                      onChange={(e) => setRiskFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm"
                    >
                      <option value="ALL">All risks</option>
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                    </select>
                  </div>
                </div>
                <div className="mt-4 max-h-[420px] overflow-auto rounded-lg border border-white/10">
                  <table className="w-full min-w-[820px] text-left text-sm">
                    <thead className="sticky top-0 bg-[#0b1b25] text-white/55">
                      <tr>
                        {["Module", "Risk", "Decision", "Probability", "Complexity", "Impacted", "Timestamp"].map((h) => (
                          <th key={h} className="px-4 py-3 font-medium">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredHistory.slice(0, 80).map((row, i) => (
                        <tr
                          key={`${row[0]}-${row[5]}-${i}`}
                          className="transition hover:bg-white/[0.04]"
                        >
                          <td className="px-4 py-3 font-semibold">{row[0]}</td>
                          <td className="px-4 py-3">
                            <span
                              className="rounded-md px-2 py-1 text-xs font-bold"
                              style={{ color: RISK_COLORS[row[2]], backgroundColor: `${RISK_COLORS[row[2]]}22` }}
                            >
                              {row[2]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-white/75">{row[3]}</td>
                          <td className="px-4 py-3">{Math.round(Number(row[4]) * 100)}%</td>
                          <td className="px-4 py-3">{Number(row[6]).toFixed(1)}</td>
                          <td className="px-4 py-3 text-white/55 text-xs">{row[1] || "—"}</td>
                          <td className="px-4 py-3 text-white/45 text-xs">{row[5]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>

            {/* Admin Controls */}
            {isAdmin && (
              <Panel className="p-5" id="admin-controls">
                <h3 className="text-xl font-bold">Admin Controls</h3>
                <p className="text-sm text-white/50">Manage modules and analyze code to auto-wire dependencies</p>
                <div className="mt-5 grid gap-5 xl:grid-cols-[1fr_1.4fr_1fr]">

                  {/* Create module */}
                  <div className="rounded-lg border border-white/10 bg-black/20 p-4">
                    <p className="font-semibold">Create module</p>
                    <input
                      value={moduleName}
                      onChange={(e) => setModuleName(e.target.value)}
                      placeholder="Module name"
                      className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm"
                    />
                    <label className="mt-3 block text-sm text-white/55">
                      Criticality: <span className="font-bold text-white">{criticality}</span>/5
                    </label>
                    <input
                      type="range" min="1" max="5" value={criticality}
                      onChange={(e) => setCriticality(Number(e.target.value))}
                      className="mt-2 w-full accent-cyan-400"
                    />
                    <div className="mt-2 flex gap-1">
                      {[1,2,3,4,5].map((v) => (
                        <div
                          key={v}
                          className="h-1.5 flex-1 rounded-full transition-all"
                          style={{ backgroundColor: v <= criticality ? (v >= 4 ? "#fb7185" : "#22d3ee") : "rgba(255,255,255,.1)" }}
                        />
                      ))}
                    </div>
                    <button
                      onClick={addModule}
                      disabled={busy}
                      className="mt-4 w-full rounded-lg bg-emerald-300 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60"
                    >
                      Add module
                    </button>
                  </div>

                  {/* Code Analyzer */}
                  <div className="rounded-lg border border-cyan-300/20 bg-black/20 p-4">
                    <p className="font-semibold text-cyan-100">Code Analyzer</p>
                    <p className="mt-1 text-xs text-white/45">
                      Paste real source code — the engine detects module references and auto-wires dependencies
                    </p>
                    <select
                      value={codeModule}
                      onChange={(e) => setCodeModule(e.target.value)}
                      className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm"
                    >
                      <option value="">This code belongs to…</option>
                      {modules.map(([name]) => <option key={name}>{name}</option>)}
                    </select>
                    <textarea
                      value={codeText}
                      onChange={(e) => setCodeText(e.target.value)}
                      placeholder={`Paste source code here.\n\nExample:\n  from EMR import get_patient\n  result = LabSystem.run_test()\n  billing_ref = Billing.charge()`}
                      rows={7}
                      className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 font-mono text-xs text-white/80 outline-none focus:border-cyan-400 resize-none"
                    />
                    <button
                      onClick={analyzeCode}
                      disabled={busy}
                      className="mt-3 w-full rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60 transition hover:bg-cyan-200"
                    >
                      Analyze Code →
                    </button>
                    <p className="mt-2 text-center text-xs text-white/30">Opens full analysis view with line-by-line insights</p>
                  </div>

                  {/* Module Registry */}
                  <div className="max-h-80 overflow-auto rounded-lg border border-white/10 bg-black/20 p-4">
                    <p className="font-semibold">Module Registry</p>
                    <p className="text-xs text-white/35 mt-0.5">{modules.length} registered</p>
                    <div className="mt-3 space-y-2">
                      {modules.map(([name, crit]) => (
                        <div key={name} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: highRiskModules.has(name) ? "#fb7185" : "#34d399" }}
                            />
                            <span className="text-sm">{name}</span>
                            <span
                              className="text-[10px] rounded px-1 py-0.5"
                              style={{ color: crit >= 4 ? "#fb7185" : "#22d3ee", backgroundColor: crit >= 4 ? "#fb718518" : "#22d3ee18" }}
                            >
                              C{crit}
                            </span>
                          </div>
                          <button onClick={() => removeModule(name)} className="text-xs text-white/30 hover:text-rose-200 transition">
                            Delete
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                </div>
              </Panel>
            )}

          </section>
        </div>
      </div>
    </main>
  );
}
