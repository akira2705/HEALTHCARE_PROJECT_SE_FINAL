"use client";

/* eslint-disable react-hooks/exhaustive-deps */

import { useEffect, useMemo, useRef, useState } from "react";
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

type User = { role: string };
type ModuleRow = [string, number];
type DependencyRow = [string, string];
type Risk = "LOW" | "MEDIUM" | "HIGH";
type HistoryRow = [string, string, Risk, string, number, string, number];
type ImpactResult = {
  impacted: string[];
  risk: Risk;
  probability: number;
  decision: string;
  complexity: number;
};

const API_URL = "http://127.0.0.1:8000";
const RISK_COLORS: Record<Risk, string> = {
  LOW: "#34d399",
  MEDIUM: "#fbbf24",
  HIGH: "#fb7185",
};

async function fetchJson(path: string) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Request failed: ${path}`);
    }

    return response.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

function getUser() {
  if (typeof window === "undefined") {
    return null;
  }

  const hasAdminCookie = document.cookie
    .split(";")
    .some((cookie) => cookie.trim() === "healthcare_user=admin");
  const saved = localStorage.getItem("user");

  if (!saved) {
    return hasAdminCookie ? { role: "admin" } : null;
  }

  try {
    const user = JSON.parse(saved) as User;

    if (user.role !== "admin" && user.role !== "patient") {
      localStorage.removeItem("user");
      return hasAdminCookie ? { role: "admin" } : null;
    }

    return user;
  } catch {
    localStorage.removeItem("user");
    return hasAdminCookie ? { role: "admin" } : null;
  }
}

function Panel({
  children,
  className = "",
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`rounded-xl border border-white/10 bg-white/[0.055] shadow-2xl shadow-black/20 backdrop-blur-xl ${className}`}
    >
      {children}
    </section>
  );
}

function MiniKpi({
  label,
  value,
  helper,
}: {
  label: string;
  value: string | number;
  helper: string;
}) {
  return (
    <Panel className="p-5 transition duration-300 hover:-translate-y-1 hover:border-cyan-300/40">
      <p className="text-sm text-white/55">{label}</p>
      <p className="mt-2 text-4xl font-black">{value}</p>
      <p className="mt-2 text-sm text-cyan-100/60">{helper}</p>
    </Panel>
  );
}

export default function AdvancedDashboard() {
  const [user] = useState<User | null>(getUser);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [modules, setModules] = useState<ModuleRow[]>([]);
  const [dependencies, setDependencies] = useState<DependencyRow[]>([]);
  const [selectedModule, setSelectedModule] = useState("");
  const [impact, setImpact] = useState<ImpactResult | null>(null);
  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [chartsReady, setChartsReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const [moduleName, setModuleName] = useState("");
  const [criticality, setCriticality] = useState(3);
  const [depModule, setDepModule] = useState("");
  const [depTarget, setDepTarget] = useState("");
  const lastHighRisk = useRef("");

  const isAdmin = user?.role === "admin";

  async function loadData(showLoader = false) {
    if (showLoader) {
      setLoading(true);
    }

    setLoadError("");

    try {
      const [historyData, modulesData, dependenciesData] = await Promise.all([
        fetchJson("/history"),
        fetchJson("/modules"),
        fetchJson("/dependencies"),
      ]);
      const nextHistory = Array.isArray(historyData.history)
        ? historyData.history
        : [];
      const nextModules = Array.isArray(modulesData.modules)
        ? modulesData.modules
        : [];

      setHistory(nextHistory);
      setModules(nextModules);
      setDependencies(
        Array.isArray(dependenciesData.dependencies)
          ? dependenciesData.dependencies
          : []
      );

      if (!selectedModule && nextModules.length > 0) {
        setSelectedModule(nextModules[0][0]);
      }

      const latestHigh = [...nextHistory].reverse().find((row) => row[2] === "HIGH");
      const latestKey = latestHigh ? `${latestHigh[0]}-${latestHigh[5]}` : "";

      if (latestKey && latestKey !== lastHighRisk.current) {
        lastHighRisk.current = latestKey;
        setToast(`High-risk event detected in ${latestHigh?.[0]}`);
      }
    } catch {
      setLoadError(
        "Backend is not responding on port 8000. Start FastAPI, then press Refresh now."
      );
      setToast("Backend not reachable on port 8000");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) {
      window.location.href = "/";
      return;
    }

    const timer = window.setTimeout(() => loadData(true), 0);
    return () => window.clearTimeout(timer);
  }, [user]);

  useEffect(() => {
    if (!autoRefresh || !user) {
      return;
    }

    const interval = window.setInterval(() => loadData(), 5000);
    return () => window.clearInterval(interval);
  }, [autoRefresh, user, selectedModule]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timer = window.setTimeout(() => setToast(""), 4200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => setChartsReady(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const sortedHistory = useMemo(
    () =>
      [...history].sort(
        (a, b) => new Date(b[5]).getTime() - new Date(a[5]).getTime()
      ),
    [history]
  );

  const filteredHistory = useMemo(
    () =>
      sortedHistory.filter((row) => {
        const body = `${row[0]} ${row[1]} ${row[3]}`.toLowerCase();
        return (
          body.includes(query.toLowerCase()) &&
          (riskFilter === "ALL" || row[2] === riskFilter)
        );
      }),
    [query, riskFilter, sortedHistory]
  );

  const trendData = useMemo(
    () =>
      [...history].slice(-18).map((row) => ({
        time: row[5].slice(11, 16),
        complexity: Number(row[6] || 0),
        probability: Math.round(Number(row[4] || 0) * 100),
      })),
    [history]
  );

  const riskData = useMemo(
    () =>
      (["LOW", "MEDIUM", "HIGH"] as Risk[]).map((risk) => ({
        name: risk,
        value: history.filter((row) => row[2] === risk).length,
      })),
    [history]
  );

  const moduleStats = useMemo(
    () =>
      modules.map(([name]) => ({
        name,
        low: history.filter((row) => row[0] === name && row[2] === "LOW").length,
        medium: history.filter((row) => row[0] === name && row[2] === "MEDIUM")
          .length,
        high: history.filter((row) => row[0] === name && row[2] === "HIGH")
          .length,
      })),
    [history, modules]
  );

  const safeDeploy = history.filter((row) => row[3] === "SAFE TO DEPLOY").length;
  const criticalSystems = modules.filter((row) => row[1] >= 4).length;
  const avgComplexity =
    history.length === 0
      ? 0
      : history.reduce((sum, row) => sum + Number(row[6] || 0), 0) /
        history.length;
  const stability =
    history.length === 0 ? 100 : Math.round((safeDeploy / history.length) * 100);
  const impactedSet = useMemo(
    () => new Set([impact ? selectedModule : "", ...(impact?.impacted ?? [])]),
    [impact, selectedModule]
  );

  async function analyze() {
    if (!selectedModule) {
      setToast("Select a module first");
      return;
    }

    setBusy(true);

    try {
      const data = await fetchJson(`/impact/${selectedModule}`);
      setImpact(data);
      setToast(`${selectedModule}: ${data.risk} risk, ${data.decision}`);
      await loadData();
    } catch {
      setToast("Impact analysis failed");
    } finally {
      setBusy(false);
    }
  }

  async function addModule() {
    if (!moduleName.trim()) {
      return;
    }

    setBusy(true);

    try {
      await fetch(
        `${API_URL}/add_module?name=${encodeURIComponent(
          moduleName
        )}&criticality=${criticality}`,
        { method: "POST" }
      );
      setToast(`${moduleName} added`);
      setModuleName("");
      await loadData();
    } catch {
      setToast("Module creation failed");
    } finally {
      setBusy(false);
    }
  }

  async function removeModule(name: string) {
    setBusy(true);

    try {
      await fetch(`${API_URL}/delete_module/${encodeURIComponent(name)}`, {
        method: "DELETE",
      });
      setToast(`${name} deleted`);
      await loadData();
    } catch {
      setToast("Module delete failed");
    } finally {
      setBusy(false);
    }
  }

  async function addDependency() {
    if (!depModule || !depTarget) {
      return;
    }

    setBusy(true);

    try {
      await fetch(
        `${API_URL}/add_dependency?module=${encodeURIComponent(
          depModule
        )}&depends_on=${encodeURIComponent(depTarget)}`,
        { method: "POST" }
      );
      setToast("Dependency created");
      await loadData();
    } catch {
      setToast("Dependency creation failed");
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem("user");
    document.cookie = "healthcare_user=; Max-Age=0; path=/";
    window.location.href = "/";
  }

  return (
    <main className="min-h-screen bg-[#061018] text-white">
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_15%_10%,rgba(45,212,191,.18),transparent_28%),radial-gradient(circle_at_88%_6%,rgba(59,130,246,.16),transparent_30%),linear-gradient(135deg,#061018,#0b2029_48%,#0e3038)]" />

      {toast && (
        <div className="fixed right-4 top-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-lg border border-cyan-300/30 bg-[#0a1b25]/95 p-4 shadow-2xl backdrop-blur-xl">
          <p className="text-sm font-semibold text-cyan-200">Live notification</p>
          <p className="mt-1 text-sm text-white/80">{toast}</p>
        </div>
      )}

      <div className="grid min-h-screen lg:grid-cols-[270px_1fr]">
        <aside className="border-b border-white/10 bg-white/[0.045] p-5 backdrop-blur-2xl lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg bg-cyan-400/15 font-black text-cyan-100 ring-1 ring-cyan-300/30">
              HC
            </div>
            <div>
              <p className="text-sm text-white/50">Healthcare Platform</p>
              <h1 className="text-lg font-bold">Impact Command</h1>
            </div>
          </div>

          <nav className="mt-8 grid gap-2 text-sm">
            {["Overview", "Risk Analytics", "Dependency Graph", "Events"].map(
              (item) => (
                <a
                  key={item}
                  href={`#${item.toLowerCase().replace(" ", "-")}`}
                  className="rounded-lg px-3 py-3 text-white/70 transition hover:bg-cyan-300/10 hover:text-cyan-100"
                >
                  {item}
                </a>
              )
            )}
            {isAdmin && (
              <a
                href="#admin-controls"
                className="rounded-lg bg-emerald-300/10 px-3 py-3 text-emerald-100"
              >
                Admin Controls
              </a>
            )}
          </nav>

          <div className="mt-8 rounded-lg border border-white/10 bg-black/20 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-white/40">
              Session
            </p>
            <p className="mt-2 text-sm">
              Role: <span className="font-semibold text-cyan-200">{user?.role}</span>
            </p>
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

        <div className="min-w-0">
          <header className="sticky top-0 z-30 border-b border-white/10 bg-[#061018]/80 px-5 py-4 backdrop-blur-xl lg:px-8">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <p className="text-sm font-medium text-cyan-200">
                  Real-time healthcare infrastructure monitoring
                </p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight">
                  Advanced Change Impact Console
                </h2>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={() => setAutoRefresh((value) => !value)}
                  className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                    autoRefresh
                      ? "bg-emerald-300 text-[#061018]"
                      : "border border-white/10 text-white/70"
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

          <section className="space-y-6 px-5 py-6 lg:px-8" id="overview">
            {loadError && (
              <div className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-4 text-sm text-amber-100">
                {loadError}
              </div>
            )}

            {!loading && !loadError && modules.length === 0 && (
              <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/10 p-4 text-sm text-cyan-100">
                No modules are registered yet. Login as admin, then use Admin
                Controls below to add modules and dependencies. The backend will
                start generating live events after modules exist.
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {loading ? (
                Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-32 animate-pulse rounded-xl bg-white/10"
                  />
                ))
              ) : (
                <>
                  <MiniKpi label="Total Modules" value={modules.length} helper="Connected care services" />
                  <MiniKpi label="Critical Systems" value={criticalSystems} helper="Criticality level 4+" />
                  <MiniKpi label="Avg Complexity" value={avgComplexity.toFixed(1)} helper="Across recorded events" />
                  <MiniKpi label="Stability Score" value={`${stability}%`} helper="Safe deployment ratio" />
                </>
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]" id="risk-analytics">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Risk Trend</h3>
                <p className="text-sm text-white/50">
                  Complexity and probability over recent events
                </p>
                <div className="mt-4 h-72">
                  {chartsReady ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                    <AreaChart data={trendData}>
                      <defs>
                        <linearGradient id="complexity" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.5} />
                          <stop offset="95%" stopColor="#22d3ee" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(255,255,255,.08)" />
                      <XAxis dataKey="time" stroke="rgba(255,255,255,.45)" />
                      <YAxis stroke="rgba(255,255,255,.45)" />
                      <Tooltip contentStyle={{ background: "#07111c", border: "1px solid rgba(255,255,255,.14)", borderRadius: 8 }} />
                      <Area dataKey="complexity" fill="url(#complexity)" stroke="#22d3ee" strokeWidth={3} />
                      <Area dataKey="probability" fill="rgba(251,113,133,.1)" stroke="#fb7185" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                  ) : (
                    <div className="h-full animate-pulse rounded-lg bg-white/10" />
                  )}
                </div>
              </Panel>

              <Panel className="p-5">
                <h3 className="text-xl font-bold">Risk Distribution</h3>
                <p className="text-sm text-white/50">Event severity mix</p>
                <div className="mt-4 h-64">
                  {chartsReady ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                    <PieChart>
                      <Pie data={riskData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={92} paddingAngle={4}>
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
              </Panel>
            </div>

            <div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Deployment Statistics</h3>
                <p className="text-sm text-white/50">Module-wise risk events</p>
                <div className="mt-4 h-80">
                  {chartsReady ? (
                  <ResponsiveContainer width="100%" height="100%" minWidth={1} minHeight={1}>
                    <BarChart data={moduleStats}>
                      <CartesianGrid stroke="rgba(255,255,255,.08)" />
                      <XAxis dataKey="name" stroke="rgba(255,255,255,.45)" />
                      <YAxis stroke="rgba(255,255,255,.45)" />
                      <Tooltip contentStyle={{ background: "#07111c", border: "1px solid rgba(255,255,255,.14)", borderRadius: 8 }} />
                      <Bar dataKey="low" stackId="a" fill="#34d399" />
                      <Bar dataKey="medium" stackId="a" fill="#fbbf24" />
                      <Bar dataKey="high" stackId="a" fill="#fb7185" />
                    </BarChart>
                  </ResponsiveContainer>
                  ) : (
                    <div className="h-full animate-pulse rounded-lg bg-white/10" />
                  )}
                </div>
              </Panel>

              <Panel className="p-5" id="dependency-graph">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-xl font-bold">Dependency Graph</h3>
                    <p className="text-sm text-white/50">
                      Impacted services highlight after analysis
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={selectedModule}
                      onChange={(event) => setSelectedModule(event.target.value)}
                      className="rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm"
                    >
                      {modules.map(([name]) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                    <button
                      onClick={analyze}
                      disabled={busy}
                      className="rounded-lg bg-cyan-400 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60"
                    >
                      Analyze
                    </button>
                  </div>
                </div>
                <DependencyGraph modules={modules} dependencies={dependencies} impacted={impactedSet} />
              </Panel>
            </div>

            <div className="grid gap-6 xl:grid-cols-[.8fr_1.2fr]">
              <Panel className="p-5">
                <h3 className="text-xl font-bold">Impact Analysis</h3>
                {impact ? (
                  <div className="mt-4 space-y-4">
                    <div className="grid grid-cols-3 gap-3">
                      <MiniValue label="Risk" value={impact.risk} />
                      <MiniValue label="Confidence" value={impact.probability} />
                      <MiniValue label="Complexity" value={impact.complexity} />
                    </div>
                    <p className="rounded-lg bg-cyan-300/10 p-4 text-sm text-cyan-100">
                      {impact.decision}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {impact.impacted.length === 0 ? (
                        <span className="rounded-md bg-white/10 px-2 py-1 text-xs">No downstream impact</span>
                      ) : (
                        impact.impacted.map((name) => (
                          <span key={name} className="rounded-md bg-rose-300/15 px-2 py-1 text-xs text-rose-100">
                            {name}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-white/55">
                    Select a module and run analysis to inspect blast radius,
                    risk confidence, complexity, and deployment decision.
                  </p>
                )}
              </Panel>

              <Panel className="p-5" id="events">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="text-xl font-bold">Event Intelligence</h3>
                    <p className="text-sm text-white/50">Search and filter recent changes</p>
                  </div>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search events"
                      className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm outline-none focus:border-cyan-300"
                    />
                    <select
                      value={riskFilter}
                      onChange={(event) => setRiskFilter(event.target.value)}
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
                        {["Module", "Risk", "Decision", "Probability", "Complexity", "Impacted", "Timestamp"].map((heading) => (
                          <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredHistory.slice(0, 80).map((row, index) => (
                        <tr key={`${row[0]}-${row[5]}-${index}`} className="transition hover:bg-white/[0.04]">
                          <td className="px-4 py-3 font-semibold">{row[0]}</td>
                          <td className="px-4 py-3">
                            <span className="rounded-md px-2 py-1 text-xs font-bold" style={{ color: RISK_COLORS[row[2]], backgroundColor: `${RISK_COLORS[row[2]]}22` }}>
                              {row[2]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-white/75">{row[3]}</td>
                          <td className="px-4 py-3">{row[4]}</td>
                          <td className="px-4 py-3">{row[6]}</td>
                          <td className="px-4 py-3 text-white/55">{row[1] || "None"}</td>
                          <td className="px-4 py-3 text-white/45">{row[5]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>
            </div>

            {isAdmin && (
              <Panel className="p-5" id="admin-controls">
                <h3 className="text-xl font-bold">Admin Controls</h3>
                <p className="text-sm text-white/50">
                  Create and delete modules and dependencies from the dashboard
                </p>
                <div className="mt-5 grid gap-5 xl:grid-cols-3">
                  <div className="rounded-lg border border-white/10 bg-black/20 p-4">
                    <p className="font-semibold">Create module</p>
                    <input value={moduleName} onChange={(event) => setModuleName(event.target.value)} placeholder="Module name" className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm" />
                    <label className="mt-3 block text-sm text-white/55">Criticality: {criticality}</label>
                    <input type="range" min="1" max="5" value={criticality} onChange={(event) => setCriticality(Number(event.target.value))} className="mt-2 w-full" />
                    <button onClick={addModule} disabled={busy} className="mt-4 w-full rounded-lg bg-emerald-300 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60">
                      Add module
                    </button>
                  </div>

                  <div className="rounded-lg border border-white/10 bg-black/20 p-4">
                    <p className="font-semibold">Create dependency</p>
                    <select value={depModule} onChange={(event) => setDepModule(event.target.value)} className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm">
                      <option value="">Module</option>
                      {modules.map(([name]) => <option key={name}>{name}</option>)}
                    </select>
                    <select value={depTarget} onChange={(event) => setDepTarget(event.target.value)} className="mt-3 w-full rounded-lg border border-white/10 bg-[#07111c] px-3 py-2 text-sm">
                      <option value="">Depends on</option>
                      {modules.map(([name]) => <option key={name}>{name}</option>)}
                    </select>
                    <button onClick={addDependency} disabled={busy} className="mt-4 w-full rounded-lg bg-cyan-300 px-4 py-2 text-sm font-bold text-[#061018] disabled:opacity-60">
                      Add dependency
                    </button>
                  </div>

                  <div className="max-h-72 overflow-auto rounded-lg border border-white/10 bg-black/20 p-4">
                    <p className="font-semibold">Module registry</p>
                    <div className="mt-3 space-y-2">
                      {modules.map(([name, moduleCriticality]) => (
                        <div key={name} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2">
                          <span className="text-sm">{name}<span className="ml-2 text-white/40">C{moduleCriticality}</span></span>
                          <button onClick={() => removeModule(name)} className="text-xs text-rose-200 hover:text-rose-100">Delete</button>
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

function MiniValue({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-3">
      <p className="text-xs text-white/45">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  );
}

function DependencyGraph({
  modules,
  dependencies,
  impacted,
}: {
  modules: ModuleRow[];
  dependencies: DependencyRow[];
  impacted: Set<string>;
}) {
  const width = 760;
  const height = 360;
  const cx = width / 2;
  const cy = height / 2;
  const radius = 118;
  const positions = new Map(
    modules.map(([name], index) => {
      const angle = (Math.PI * 2 * index) / Math.max(modules.length, 1) - Math.PI / 2;
      return [
        name,
        { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius },
      ] as const;
    })
  );

  return (
    <div className="mt-5 overflow-hidden rounded-lg border border-white/10 bg-black/20">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-[360px] w-full">
        <defs>
          <filter id="node-glow">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {dependencies.map(([module, dependsOn], index) => {
          const from = positions.get(dependsOn);
          const to = positions.get(module);
          const active = impacted.has(module) || impacted.has(dependsOn);

          if (!from || !to) {
            return null;
          }

          return (
            <line
              key={`${module}-${dependsOn}-${index}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={active ? "#22d3ee" : "rgba(255,255,255,.18)"}
              strokeWidth={active ? 3 : 1.5}
              filter={active ? "url(#node-glow)" : undefined}
            />
          );
        })}
        {modules.map(([name, criticality]) => {
          const position = positions.get(name);
          const active = impacted.has(name);

          if (!position) {
            return null;
          }

          return (
            <g key={name}>
              <circle
                cx={position.x}
                cy={position.y}
                r={active ? 31 : 25}
                fill={active ? "rgba(34,211,238,.24)" : "rgba(255,255,255,.08)"}
                stroke={criticality >= 4 ? "#fb7185" : "#67e8f9"}
                strokeWidth={active ? 3 : 1.5}
                filter={active ? "url(#node-glow)" : undefined}
              />
              <text x={position.x} y={position.y + 4} textAnchor="middle" className="fill-white text-[11px] font-semibold">
                {name.length > 11 ? `${name.slice(0, 10)}...` : name}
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
