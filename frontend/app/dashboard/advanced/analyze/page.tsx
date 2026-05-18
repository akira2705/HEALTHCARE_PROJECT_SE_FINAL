"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// ─── Types ───────────────────────────────────────────────────────────────────

type Risk = "LOW" | "MEDIUM" | "HIGH";

interface Insight {
  id:             number;
  line:           number;
  type:           "dependency" | "import" | "call" | "function" | "branch" | "return" | "info";
  message:        string;
  module?:        string;
  complexityDelta: number;
}

interface ApiResult {
  module:                     string;
  detected_references:        string[];
  newly_created_dependencies: string[];
  already_existed:            string[];
  impact: {
    impacted:    string[];
    risk:        Risk;
    probability: number;
    decision:    string;
    complexity:  number;
  };
}

interface SystemStats {
  avgComplexity: number;
  stability:     number;
  totalEvents:   number;
  highRisk:      number;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const API_URL = "http://127.0.0.1:8000";

const HC_MODULES = ["EMR", "Billing", "PatientPortal", "Pharmacy", "LabSystem", "Claims"];

const RISK_COLORS: Record<Risk, string> = {
  LOW:    "#34d399",
  MEDIUM: "#fbbf24",
  HIGH:   "#fb7185",
};

const INSIGHT_STYLE: Record<string, { text: string; bg: string; border: string; icon: string }> = {
  dependency: { text: "text-cyan-300",    bg: "bg-cyan-300/10",    border: "border-cyan-300/40",    icon: "⬡" },
  import:     { text: "text-blue-300",    bg: "bg-blue-300/10",    border: "border-blue-300/40",    icon: "⬢" },
  call:       { text: "text-amber-300",   bg: "bg-amber-300/10",   border: "border-amber-300/40",   icon: "⚡" },
  function:   { text: "text-purple-300",  bg: "bg-purple-300/10",  border: "border-purple-300/40",  icon: "ƒ" },
  branch:     { text: "text-yellow-300",  bg: "bg-yellow-300/10",  border: "border-yellow-300/40",  icon: "⑂" },
  return:     { text: "text-emerald-300", bg: "bg-emerald-300/10", border: "border-emerald-300/40", icon: "↩" },
  info:       { text: "text-white/50",    bg: "bg-white/5",        border: "border-white/10",       icon: "○" },
};

// ─── Insight generator ───────────────────────────────────────────────────────

function detectInsights(line: string, lineNum: number, knownModules: string[]): Omit<Insight, "id">[] {
  const t = line.trim();
  const results: Omit<Insight, "id">[] = [];
  if (!t || t.startsWith("#") || t.startsWith("//") || t.startsWith("*")) return results;

  // from X import ... / import X
  const fromMatch   = t.match(/^from\s+(\w+)\s+import/);
  const importMatch = t.match(/^import\s+(\w+)/);
  if (fromMatch || importMatch) {
    const mod  = (fromMatch?.[1] ?? importMatch?.[1]) ?? "";
    const isHC = knownModules.includes(mod);
    results.push({
      line: lineNum,
      type: isHC ? "dependency" : "import",
      message: isHC
        ? `Healthcare module ${mod} — inter-service dependency detected`
        : `External package import: ${mod}`,
      module: isHC ? mod : undefined,
      complexityDelta: isHC ? 1.5 : 0.5,
    });
    return results;
  }

  // Cross-module runtime calls  e.g. EMR.get_patient(...)
  for (const mod of knownModules) {
    if (new RegExp(`\\b${mod}\\b`).test(t) && !t.startsWith("def ") && !t.startsWith("class ")) {
      results.push({
        line:  lineNum,
        type:  "call",
        message: `Runtime call into ${mod} — adds cross-service coupling`,
        module: mod,
        complexityDelta: 1,
      });
      break;
    }
  }

  // Function definition
  const defMatch = t.match(/^def\s+(\w+)\s*\(/);
  if (defMatch) {
    results.push({
      line:  lineNum,
      type:  "function",
      message: `Function ${defMatch[1]}() — public API surface area increases`,
      complexityDelta: 0.5,
    });
  }

  // Class definition
  const classMatch = t.match(/^class\s+(\w+)/);
  if (classMatch && !defMatch) {
    results.push({
      line:  lineNum,
      type:  "function",
      message: `Class ${classMatch[1]} — new abstraction layer introduced`,
      complexityDelta: 1,
    });
  }

  // Control flow & error handling
  if (/^(if\s|elif\s|else:|for\s|while\s)/.test(t)) {
    results.push({
      line:  lineNum,
      type:  "branch",
      message: "Conditional branching — cyclomatic complexity +1",
      complexityDelta: 1,
    });
  } else if (/^(try:|except\s|except:|finally:)/.test(t)) {
    results.push({
      line:  lineNum,
      type:  "branch",
      message: "Exception handling — adds fault-tolerance path",
      complexityDelta: 0.5,
    });
  }

  // Return statement (only if nothing else flagged)
  if (t.startsWith("return ") && results.length === 0) {
    results.push({
      line:  lineNum,
      type:  "return",
      message: "Return path — output boundary defined",
      complexityDelta: 0,
    });
  }

  return results;
}

// ─── StatBox ─────────────────────────────────────────────────────────────────

function StatBox({
  label, value, sub, color,
}: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-5">
      <p className="text-xs uppercase tracking-widest text-white/35">{label}</p>
      <p className="mt-2 text-4xl font-black" style={color ? { color } : undefined}>{value}</p>
      {sub && <p className="mt-1 text-xs text-white/40">{sub}</p>}
    </div>
  );
}

// ─── DiffBadge ───────────────────────────────────────────────────────────────

function DiffBadge({ delta, unit = "", invert = false }: { delta: number; unit?: string; invert?: boolean }) {
  const bad = invert ? delta < 0 : delta > 0;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm font-bold ${
      delta === 0 ? "bg-white/10 text-white/50" :
      bad ? "bg-rose-300/15 text-rose-300" : "bg-emerald-300/15 text-emerald-300"
    }`}>
      {delta > 0 ? "+" : ""}{delta.toFixed(1)}{unit}
    </span>
  );
}

// ─── Main page ───────────────────────────────────────────────────────────────

export default function AnalyzePage() {
  const router = useRouter();

  const [moduleName,   setModuleName]   = useState("");
  const [codeLines,    setCodeLines]    = useState<string[]>([]);
  const [knownModules, setKnownModules] = useState<string[]>([...HC_MODULES]);

  // Animation state
  const [phase,       setPhase]       = useState<"boot" | "reading" | "finalizing" | "done">("boot");
  const [currentLine, setCurrentLine] = useState(-1);
  const [insights,    setInsights]    = useState<Insight[]>([]);
  const [complexity,  setComplexity]  = useState(0);

  // Data from API
  const [apiResult,   setApiResult]   = useState<ApiResult | null>(null);
  const [systemStats, setSystemStats] = useState<SystemStats | null>(null);
  const [moduleStats, setModuleStats] = useState<{ avgComplexity: number; stability: number; risk: Risk } | null>(null);

  const insightIdRef  = useRef(0);
  const codeScrollRef = useRef<HTMLDivElement>(null);
  const insightEndRef = useRef<HTMLDivElement>(null);
  const apiDoneRef    = useRef(false);

  // ── On mount: load session data + fetch stats + call API ─────────────────

  useEffect(() => {
    const mod  = sessionStorage.getItem("hc_analyze_module") ?? "";
    const code = sessionStorage.getItem("hc_analyze_code")  ?? "";
    if (!mod || !code) { router.push("/dashboard/advanced"); return; }

    setModuleName(mod);
    setCodeLines(code.split("\n"));

    // Fetch system stats
    Promise.all([
      fetch(`${API_URL}/history`).then(r => r.json()).catch(() => ({ history: [] })),
      fetch(`${API_URL}/modules`).then(r => r.json()).catch(() => ({ modules: [] })),
    ]).then(([hData, mData]) => {
      const hist: unknown[]   = Array.isArray(hData.history) ? hData.history : [];
      const mods: unknown[]   = Array.isArray(mData.modules) ? mData.modules : [];

      const rows      = hist as [string, string, Risk, string, number, string, number][];
      const safe      = rows.filter(r => r[3] === "SAFE TO DEPLOY").length;
      const avgComp   = rows.length === 0 ? 0 : rows.reduce((s, r) => s + Number(r[6] || 0), 0) / rows.length;
      const stab      = rows.length === 0 ? 100 : Math.round((safe / rows.length) * 100);
      const highCount = rows.filter(r => r[2] === "HIGH").length;

      setSystemStats({ avgComplexity: avgComp, stability: stab, totalEvents: rows.length, highRisk: highCount });

      // Module-specific stats
      const mine     = rows.filter(r => r[0] === mod);
      const modSafe  = mine.filter(r => r[3] === "SAFE TO DEPLOY").length;
      const modAvg   = mine.length === 0 ? 0 : mine.reduce((s, r) => s + Number(r[6] || 0), 0) / mine.length;
      const modStab  = mine.length === 0 ? 100 : Math.round((modSafe / mine.length) * 100);
      const last     = mine[mine.length - 1];
      setModuleStats({ avgComplexity: modAvg, stability: modStab, risk: last ? last[2] : "LOW" });

      // Extend known modules list
      const modNames = (mods as [string, number][]).map(m => m[0]);
      setKnownModules(prev => [...new Set([...prev, ...modNames])]);
    });

    // Call the analyze API in background
    fetch(
      `${API_URL}/analyze_code?module=${encodeURIComponent(mod)}&code=${encodeURIComponent(code)}`,
      { method: "POST" }
    )
      .then(r => r.json())
      .then(data => {
        setApiResult(data);
        apiDoneRef.current = true;
      })
      .catch(() => { apiDoneRef.current = true; });

    // Short boot delay then start reading
    const t = setTimeout(() => setPhase("reading"), 700);
    return () => clearTimeout(t);
  }, []);

  // ── Line-by-line reading animation ───────────────────────────────────────

  useEffect(() => {
    if (phase !== "reading" || codeLines.length === 0) return;

    const nonEmptyLines = codeLines.filter(l => l.trim()).length;
    const msPerLine     = Math.min(900, Math.max(350, 10000 / Math.max(nonEmptyLines, 1)));

    if (currentLine >= codeLines.length - 1) {
      setPhase("finalizing");
      return;
    }

    const t = setTimeout(() => {
      const next        = currentLine + 1;
      setCurrentLine(next);

      const newInsights = detectInsights(codeLines[next], next + 1, knownModules)
        .map(ins => ({ ...ins, id: insightIdRef.current++ }));

      if (newInsights.length > 0) {
        setInsights(prev => [...prev, ...newInsights]);
        setComplexity(prev => prev + newInsights.reduce((s, i) => s + i.complexityDelta, 0));
        // Scroll insight panel to bottom
        setTimeout(() => insightEndRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      }

      // Scroll code to current line
      const lineEl = codeScrollRef.current?.querySelector(`[data-line="${next}"]`);
      lineEl?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, msPerLine);

    return () => clearTimeout(t);
  }, [phase, currentLine, codeLines, knownModules]);

  // ── Finalizing → Done ─────────────────────────────────────────────────────

  useEffect(() => {
    if (phase !== "finalizing") return;
    // Wait for API result (poll briefly) then transition
    let attempts = 0;
    const id = setInterval(() => {
      attempts++;
      if (apiDoneRef.current || attempts > 20) {
        clearInterval(id);
        setTimeout(() => setPhase("done"), 600);
      }
    }, 200);
    return () => clearInterval(id);
  }, [phase]);

  // ── Derived comparison values ─────────────────────────────────────────────

  const beforeComplexity = moduleStats?.avgComplexity ?? systemStats?.avgComplexity ?? 0;
  const beforeStability  = moduleStats?.stability     ?? systemStats?.stability     ?? 100;
  const beforeRisk       = moduleStats?.risk          ?? "LOW";

  const afterComplexity  = apiResult?.impact.complexity ?? (beforeComplexity + complexity * 0.5);
  const afterRisk        = apiResult?.impact.risk       ?? "LOW";
  const afterDecision    = apiResult?.impact.decision   ?? "REVIEW REQUIRED";
  const newDeps          = apiResult?.newly_created_dependencies?.length ?? 0;
  const afterStability   = Math.max(0, beforeStability - newDeps * 4);

  const complexityDelta  = afterComplexity  - beforeComplexity;
  const stabilityDelta   = afterStability   - beforeStability;

  // Verdict: judge the CHANGE, not pre-existing absolute values
  const riskWorsened    = afterRisk === "HIGH" && beforeRisk !== "HIGH";
  const complexityBad   = complexityDelta > 4;
  const stabilityBad    = stabilityDelta < -15; // only penalise if THIS code caused a >15% drop

  const isWorth = !riskWorsened && !complexityBad && !stabilityBad;

  const verdictLabel = isWorth ? "YES — WORTH IMPLEMENTING" : "NO — NOT RECOMMENDED";
  const verdictReason = isWorth
    ? complexityDelta <= 0
      ? `${moduleName} complexity actually decreased by ${Math.abs(complexityDelta).toFixed(1)} and risk stayed ${afterRisk}. This code is an improvement — safe to deploy.`
      : `${moduleName} complexity increase of ${complexityDelta.toFixed(1)} is within acceptable limits and risk stays ${afterRisk}. Safe to move forward.`
    : riskWorsened
    ? `This code pushes ${moduleName} from ${beforeRisk} to HIGH risk. Block deployment until inter-service dependencies are reduced.`
    : complexityBad
    ? `Complexity would increase by ${complexityDelta.toFixed(1)} in a single change — too steep. Break this into smaller deployments.`
    : `This code causes a ${Math.abs(stabilityDelta).toFixed(0)}% drop in deployment stability. Review and reduce the new dependencies before merging.`;

  // ── Render ────────────────────────────────────────────────────────────────

  const progressPct = codeLines.length === 0 ? 0 : Math.round(((currentLine + 1) / codeLines.length) * 100);

  return (
    <main className="min-h-screen bg-[#061018] text-white">
      <div className="fixed inset-0 -z-10 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,.12),transparent_40%),linear-gradient(135deg,#061018,#0b2029)]" />

      {/* ── Header ── */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#061018]/90 px-6 py-4 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/dashboard/advanced")}
              className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-white/60 transition hover:border-cyan-300/30 hover:text-cyan-100"
            >
              ← Back
            </button>
            <div>
              <p className="text-xs text-white/40 uppercase tracking-widest">Code Analysis</p>
              <h1 className="text-xl font-bold">
                Module: <span className="text-cyan-300">{moduleName}</span>
              </h1>
            </div>
          </div>

          {/* Status indicator */}
          <div className="flex items-center gap-4">
            {phase === "reading" && (
              <div className="flex items-center gap-3">
                <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="text-xs text-cyan-300 font-mono">
                  LINE {Math.max(currentLine + 1, 0)} / {codeLines.length}
                </span>
              </div>
            )}
            {phase === "finalizing" && (
              <div className="flex items-center gap-2 text-sm text-amber-300">
                <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse" />
                Finalizing analysis…
              </div>
            )}
            {phase === "done" && (
              <div className="flex items-center gap-2 text-sm text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Analysis complete
              </div>
            )}
            {/* Live complexity meter */}
            <div className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-center">
              <p className="text-[10px] uppercase tracking-widest text-white/35">Live Complexity</p>
              <p className="text-xl font-black text-cyan-300">{complexity.toFixed(1)}</p>
            </div>
          </div>
        </div>
      </header>

      {/* ── Main body ── */}
      <div className="p-6 space-y-6">

        {/* Boot state */}
        {phase === "boot" && (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="h-8 w-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
            <p className="text-white/50 text-sm">Loading code…</p>
          </div>
        )}

        {/* Code reader + Insights panel */}
        {phase !== "boot" && (
          <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">

            {/* ── Code viewer ── */}
            <div className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                <div className="flex gap-1.5">
                  <span className="h-3 w-3 rounded-full bg-rose-400/70" />
                  <span className="h-3 w-3 rounded-full bg-amber-400/70" />
                  <span className="h-3 w-3 rounded-full bg-emerald-400/70" />
                </div>
                <p className="text-xs font-mono text-white/35">{moduleName}.py</p>
                <p className="text-xs text-white/25">{codeLines.length} lines</p>
              </div>
              <div
                ref={codeScrollRef}
                className="overflow-auto max-h-[520px] p-4 font-mono text-sm leading-7"
              >
                {codeLines.map((line, i) => {
                  const isActive  = i === currentLine;
                  const isPast    = i < currentLine;
                  const hasInsight = insights.some(ins => ins.line === i + 1);
                  return (
                    <div
                      key={i}
                      data-line={i}
                      className={`relative flex items-start gap-3 rounded-md px-2 transition-all duration-200 ${
                        isActive
                          ? "bg-cyan-400/10 border border-cyan-400/30"
                          : hasInsight && isPast
                          ? "bg-white/[0.03]"
                          : ""
                      }`}
                    >
                      {/* Line number */}
                      <span className={`select-none w-6 shrink-0 text-right text-xs pt-1 ${
                        isActive ? "text-cyan-400 font-bold" : "text-white/20"
                      }`}>
                        {i + 1}
                      </span>

                      {/* Scan line animation */}
                      {isActive && (
                        <span className="absolute left-0 top-0 h-full w-0.5 rounded-full bg-cyan-400 animate-pulse" />
                      )}

                      {/* Code content */}
                      <span className={`flex-1 whitespace-pre-wrap break-all ${
                        isActive
                          ? "text-white"
                          : isPast
                          ? "text-white/65"
                          : "text-white/30"
                      }`}>
                        {line || " "}
                      </span>

                      {/* Insight dot on line */}
                      {hasInsight && isPast && (
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400 animate-pulse" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* ── Insights panel ── */}
            <div className="rounded-xl border border-white/10 bg-white/[0.04] overflow-hidden flex flex-col">
              <div className="border-b border-white/10 px-4 py-3 flex items-center justify-between">
                <p className="text-sm font-semibold">Live Insights</p>
                <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-xs text-cyan-300">
                  {insights.length} detected
                </span>
              </div>

              {insights.length === 0 && phase === "reading" && (
                <div className="flex flex-col items-center justify-center flex-1 py-16 gap-3 text-white/30">
                  <span className="text-2xl animate-pulse">⬡</span>
                  <p className="text-sm">Reading code…</p>
                </div>
              )}

              <div className="overflow-auto max-h-[480px] p-3 space-y-2">
                {insights.map((ins, idx) => {
                  const style = INSIGHT_STYLE[ins.type] ?? INSIGHT_STYLE.info;
                  return (
                    <div
                      key={ins.id}
                      className={`rounded-lg border p-3 ${style.bg} ${style.border} animate-fade-slide`}
                      style={{ animationDelay: `${idx * 30}ms` }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className={`text-base ${style.text}`}>{style.icon}</span>
                          <span className={`text-[10px] font-bold uppercase tracking-widest ${style.text}`}>
                            Line {ins.line}
                          </span>
                          {ins.module && (
                            <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-white/70">
                              {ins.module}
                            </span>
                          )}
                        </div>
                        {ins.complexityDelta > 0 && (
                          <span className="shrink-0 rounded bg-rose-300/15 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                            +{ins.complexityDelta} cmplx
                          </span>
                        )}
                      </div>
                      <p className={`mt-1.5 text-xs leading-relaxed ${style.text} opacity-80`}>
                        {ins.message}
                      </p>
                    </div>
                  );
                })}
                <div ref={insightEndRef} />
              </div>
            </div>
          </div>
        )}

        {/* ── Finalizing spinner ── */}
        {phase === "finalizing" && (
          <div className="flex items-center justify-center gap-3 py-6 text-white/50 text-sm">
            <span className="h-4 w-4 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
            Computing before/after comparison…
          </div>
        )}

        {/* ── Before / After comparison ── */}
        {phase === "done" && (
          <div className="space-y-5 animate-fade-slide">

            <div className="flex items-center gap-3">
              <h2 className="text-xl font-bold">Impact Comparison</h2>
              <span className="text-xs text-white/40 rounded-full border border-white/10 px-3 py-1">
                {moduleName} — before vs after this code
              </span>
            </div>

            <div className="grid gap-4 md:grid-cols-3">

              {/* BEFORE */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-white/40" />
                  <p className="text-sm font-semibold text-white/60 uppercase tracking-widest">Current State</p>
                </div>
                <StatBox
                  label="Module Complexity"
                  value={beforeComplexity.toFixed(1)}
                  sub="Average across recorded events"
                  color={beforeComplexity > 8 ? "#fb7185" : beforeComplexity > 4 ? "#fbbf24" : "#34d399"}
                />
                <StatBox
                  label="Deploy Stability"
                  value={`${beforeStability}%`}
                  sub="Safe deploy ratio"
                  color={beforeStability > 60 ? "#34d399" : beforeStability > 30 ? "#fbbf24" : "#fb7185"}
                />
                <StatBox
                  label="Risk Level"
                  value={beforeRisk}
                  color={RISK_COLORS[beforeRisk]}
                />
              </div>

              {/* AFTER */}
              <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/[0.03] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
                  <p className="text-sm font-semibold text-cyan-300 uppercase tracking-widest">After Implementation</p>
                </div>
                <StatBox
                  label="Projected Complexity"
                  value={afterComplexity.toFixed(1)}
                  sub="With new dependencies included"
                  color={afterComplexity > 8 ? "#fb7185" : afterComplexity > 4 ? "#fbbf24" : "#34d399"}
                />
                <StatBox
                  label="Projected Stability"
                  value={`${afterStability}%`}
                  sub={`−${newDeps} new dependency${newDeps !== 1 ? "ies" : "y"}`}
                  color={afterStability > 60 ? "#34d399" : afterStability > 30 ? "#fbbf24" : "#fb7185"}
                />
                <StatBox
                  label="Projected Risk"
                  value={afterRisk}
                  sub={afterDecision}
                  color={RISK_COLORS[afterRisk]}
                />
              </div>

              {/* DIFFERENCE */}
              <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  <p className="text-sm font-semibold text-amber-300 uppercase tracking-widest">Delta</p>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-1">
                  <p className="text-[10px] uppercase tracking-widest text-white/35">Complexity Change</p>
                  <div className="mt-2">
                    <DiffBadge delta={complexityDelta} />
                  </div>
                  <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-1000"
                      style={{
                        width: `${Math.min(100, Math.abs(complexityDelta) * 10)}%`,
                        backgroundColor: complexityDelta > 3 ? "#fb7185" : complexityDelta > 1 ? "#fbbf24" : "#34d399",
                      }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-1">
                  <p className="text-[10px] uppercase tracking-widest text-white/35">Stability Change</p>
                  <div className="mt-2">
                    <DiffBadge delta={stabilityDelta} unit="%" invert />
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] uppercase tracking-widest text-white/35">New Dependencies</p>
                  <p className="mt-2 text-3xl font-black text-white">{newDeps}</p>
                  {apiResult?.newly_created_dependencies && apiResult.newly_created_dependencies.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {apiResult.newly_created_dependencies.map(d => (
                        <span key={d} className="rounded bg-cyan-300/15 px-2 py-0.5 text-[10px] text-cyan-200">{d}</span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                  <p className="text-[10px] uppercase tracking-widest text-white/35">Code Insights Found</p>
                  <p className="mt-2 text-3xl font-black text-white">{insights.length}</p>
                  <p className="text-xs text-white/35 mt-1">across {codeLines.length} lines</p>
                </div>
              </div>
            </div>

            {/* ── Final verdict ── */}
            <div
              className={`rounded-xl border-2 p-6 flex flex-col sm:flex-row items-start sm:items-center gap-4 ${
                isWorth
                  ? "border-emerald-400/40 bg-emerald-400/[0.06]"
                  : "border-rose-400/40 bg-rose-400/[0.06]"
              }`}
            >
              <div
                className={`shrink-0 grid h-14 w-14 place-items-center rounded-full text-2xl font-black ${
                  isWorth ? "bg-emerald-400/20 text-emerald-300" : "bg-rose-400/20 text-rose-300"
                }`}
              >
                {isWorth ? "✓" : "✗"}
              </div>
              <div className="flex-1">
                <p className={`text-xs uppercase tracking-widest font-semibold mb-1 ${
                  isWorth ? "text-emerald-400/70" : "text-rose-400/70"
                }`}>
                  Final Verdict — {moduleName}
                </p>
                <p className={`text-xl font-black ${isWorth ? "text-emerald-300" : "text-rose-300"}`}>
                  {verdictLabel}
                </p>
                <p className="mt-1.5 text-sm text-white/60 leading-relaxed">
                  {verdictReason}
                </p>
              </div>
              <button
                onClick={() => router.push("/dashboard/advanced")}
                className={`shrink-0 rounded-lg px-5 py-2.5 text-sm font-bold text-[#061018] transition ${
                  isWorth ? "bg-emerald-300 hover:bg-emerald-200" : "bg-rose-300 hover:bg-rose-200"
                }`}
              >
                Back to Dashboard
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
