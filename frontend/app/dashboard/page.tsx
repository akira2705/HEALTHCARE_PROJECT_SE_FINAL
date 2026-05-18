"use client";

import { useEffect, useMemo, useState } from "react";

type User = {
  role: string;
};

type HistoryRow = [
  module: string,
  impacted: string,
  risk: string,
  decision: string,
  probability: number,
  timestamp: string,
  complexity: number
];

const API_URL = "http://127.0.0.1:8000";

function hasAdminCookie() {
  if (typeof document === "undefined") {
    return false;
  }

  return document.cookie
    .split(";")
    .some((cookie) => cookie.trim() === "healthcare_user=admin");
}

export default function Dashboard() {
  const [user] = useState<User | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }

    const savedUser = localStorage.getItem("user");

    if (!savedUser) {
      return hasAdminCookie() ? { role: "admin" } : null;
    }

    try {
      const user = JSON.parse(savedUser) as User;

      if (user.role !== "admin" && user.role !== "patient") {
        localStorage.removeItem("user");
        return null;
      }

      return user;
    } catch {
      localStorage.removeItem("user");
      return hasAdminCookie() ? { role: "admin" } : null;
    }
  });
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadHistory() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/history`);

      if (!response.ok) {
        throw new Error("Backend returned an error");
      }

      const data = await response.json();
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      setError("Backend not reachable. Start FastAPI on port 8000.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!user) {
      window.location.href = "/";
      return;
    }

    const timer = window.setTimeout(() => {
      loadHistory();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [user]);

  const sortedHistory = useMemo(
    () =>
      [...history].sort(
        (a, b) =>
          new Date(b[5]).getTime() - new Date(a[5]).getTime()
      ),
    [history]
  );

  const highRiskCount = history.filter((row) => row[2] === "HIGH").length;
  const safeDeployCount = history.filter(
    (row) => row[3] === "SAFE TO DEPLOY"
  ).length;

  function handleLogout() {
    localStorage.removeItem("user");
    document.cookie = "healthcare_user=; Max-Age=0; path=/";
    window.location.href = "/";
  }

  return (
    <main className="min-h-screen bg-[#07111c] text-white">
      <header className="border-b border-white/10 bg-[#081923]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <div>
            <p className="text-sm font-medium text-cyan-300">
              Healthcare Access Portal
            </p>
            <h1 className="mt-1 text-3xl font-bold">
              Change Impact Dashboard
            </h1>
          </div>

          <div className="flex items-center gap-4">
            <a
              href="/dashboard/advanced"
              className="rounded-md border border-cyan-300/30 px-4 py-2 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/10"
            >
              Advanced Console
            </a>
            <span className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm text-white/75">
              {user?.role ?? "User"}
            </span>
            <button
              onClick={handleLogout}
              className="rounded-md bg-cyan-500 px-4 py-2 text-sm font-semibold text-[#061018] transition hover:bg-cyan-300"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-7xl px-6 py-8">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-white/[0.06] p-5">
            <p className="text-sm text-white/60">Total Events</p>
            <p className="mt-2 text-4xl font-bold">{history.length}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.06] p-5">
            <p className="text-sm text-white/60">High Risk</p>
            <p className="mt-2 text-4xl font-bold text-red-300">
              {highRiskCount}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/[0.06] p-5">
            <p className="text-sm text-white/60">Safe Deploy</p>
            <p className="mt-2 text-4xl font-bold text-emerald-300">
              {safeDeployCount}
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-lg border border-white/10 bg-white/[0.04]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <h2 className="text-xl font-semibold">Recent Events</h2>
            <button
              onClick={loadHistory}
              className="rounded-md border border-white/10 px-3 py-2 text-sm font-medium text-white/80 transition hover:border-cyan-300 hover:text-cyan-200"
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="px-5 py-8 text-white/70">Loading dashboard...</p>
          ) : error ? (
            <p className="px-5 py-8 text-amber-200">{error}</p>
          ) : sortedHistory.length === 0 ? (
            <p className="px-5 py-8 text-white/70">
              No events yet. Add modules or run an impact analysis from the
              backend tools.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-white/[0.05] text-white/60">
                  <tr>
                    <th className="px-5 py-3 font-medium">Module</th>
                    <th className="px-5 py-3 font-medium">Impacted</th>
                    <th className="px-5 py-3 font-medium">Risk</th>
                    <th className="px-5 py-3 font-medium">Decision</th>
                    <th className="px-5 py-3 font-medium">Probability</th>
                    <th className="px-5 py-3 font-medium">Complexity</th>
                    <th className="px-5 py-3 font-medium">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sortedHistory.slice(0, 20).map((row, index) => (
                    <tr key={`${row[0]}-${row[5]}-${index}`}>
                      <td className="px-5 py-4 font-medium">{row[0]}</td>
                      <td className="px-5 py-4 text-white/70">
                        {row[1] || "None"}
                      </td>
                      <td className="px-5 py-4">
                        <span className="rounded-md bg-white/10 px-2 py-1 text-xs font-semibold">
                          {row[2]}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-white/80">{row[3]}</td>
                      <td className="px-5 py-4">{row[4]}</td>
                      <td className="px-5 py-4">{row[6]}</td>
                      <td className="px-5 py-4 text-white/60">{row[5]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
