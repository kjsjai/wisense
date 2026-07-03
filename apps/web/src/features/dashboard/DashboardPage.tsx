import { useEffect, useState } from "react";
import type { ActivityPoint, AnalyticsSummary, SystemStatus } from "@wisense/shared";
import { DASHBOARD_REFRESH_MS } from "@wisense/shared";
import { get } from "../../lib/api";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";

const STATE_STYLE: Record<string, string> = {
  online: "text-green-500",
  idle: "text-slate-400",
  connecting: "text-amber-500",
  degraded: "text-amber-500",
  offline: "text-red-500",
};

/**
 * Dashboard — KPI cards + zone summary. Charts (activity over time,
 * occupancy by location) are TODO(impl); the data endpoints already exist
 * (GET /analytics/activity, GET /analytics/occupancy).
 */
export function DashboardPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      get<AnalyticsSummary>("/analytics/summary")
        .then((s) => alive && setSummary(s))
        .catch((e) => alive && setError(e.message));
    load();
    const t = setInterval(load, DASHBOARD_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const kpis = summary
    ? [
        { label: "Current occupancy", value: summary.currentOccupancy },
        {
          label: "Active sensors",
          value: `${summary.activeSensors}/${summary.sensorsTotal}`,
        },
        { label: "Detections today", value: summary.detectionsToday },
        { label: "Anomalies (24h)", value: summary.anomalies24h },
      ]
    : [];

  const { data: system } = usePoll<SystemStatus>("/system/status", 5000);

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Dashboard</h1>
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <Panel title="System Status" className="mb-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {system?.components.map((c) => (
            <div key={c.name} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              <div className="text-xs text-slate-500">{c.label}</div>
              <div className={`mt-1 text-sm font-bold uppercase ${STATE_STYLE[c.state] ?? ""}`}>
                {c.state}
              </div>
              {c.detail && <div className="mt-0.5 text-[11px] text-slate-400">{c.detail}</div>}
            </div>
          ))}
        </div>
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="System Metrics">
          <dl className="space-y-3 text-sm">
            {system &&
              (
                [
                  ["CPU Usage", system.metrics.cpuPct],
                  ["Memory Usage", system.metrics.memoryPct],
                  ["Disk Usage", system.metrics.diskPct],
                ] as const
              ).map(([label, pct]) => (
                <div key={label}>
                  <div className="mb-1 flex justify-between">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-mono">{pct}%</dd>
                  </div>
                  <Meter value={pct / 100} />
                </div>
              ))}
          </dl>
        </Panel>
        <Panel title="Live Statistics">
          <div className="grid h-full grid-cols-3 place-items-center gap-4">
            <Stat label="Active Persons" value={system?.liveStats.activePersons ?? 0} />
            <Stat label="Avg Confidence" value={`${system?.liveStats.avgConfidencePct ?? 0}%`} />
            <Stat label="Total Detections" value={system?.liveStats.totalDetections ?? 0} />
          </div>
        </Panel>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="text-sm text-slate-500">{k.label}</div>
            <div className="mt-1 text-3xl font-bold">{k.value}</div>
          </div>
        ))}
      </div>

      <h2 className="mb-3 text-lg font-semibold">Zones</h2>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-2">Zone</th>
              <th className="px-4 py-2">Presence</th>
              <th className="px-4 py-2">Occupancy</th>
              <th className="px-4 py-2">Trend</th>
            </tr>
          </thead>
          <tbody>
            {summary?.zones.map((z) => (
              <tr key={z.zoneId} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-2 font-medium">{z.name}</td>
                <td className="px-4 py-2">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      z.presence ? "bg-green-500" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  />
                </td>
                <td className="px-4 py-2">{z.occupancyEstimate}</td>
                <td className="px-4 py-2 capitalize">{z.trend}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        <ActivityChart />
      </div>
    </div>
  );
}

/** 24 h activity chart — motion (area) + occupancy (line), hourly buckets. */
function ActivityChart() {
  const { data: points } = usePoll<ActivityPoint[]>(
    "/analytics/activity?bucket=hour",
    60_000,
  );
  if (!points || points.length < 2) return null;

  const W = 900;
  const H = 220;
  const pad = { l: 34, r: 40, t: 10, b: 24 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const maxOcc = Math.max(1, ...points.map((p) => p.occupancyEstimate));
  const x = (i: number) => pad.l + (i / (points.length - 1)) * plotW;
  const yMotion = (v: number) => pad.t + plotH - Math.min(1, v) * plotH;
  const yOcc = (v: number) => pad.t + plotH - (v / maxOcc) * plotH;

  const motionArea =
    `M ${x(0)} ${yMotion(points[0].motionScore)} ` +
    points.map((p, i) => `L ${x(i)} ${yMotion(p.motionScore)}`).join(" ") +
    ` L ${x(points.length - 1)} ${pad.t + plotH} L ${x(0)} ${pad.t + plotH} Z`;
  const occLine =
    `M ${x(0)} ${yOcc(points[0].occupancyEstimate)} ` +
    points.map((p, i) => `L ${x(i)} ${yOcc(p.occupancyEstimate)}`).join(" ");

  return (
    <Panel title="Activity — last 24 h (hourly)">
      <div className="mb-2 flex gap-4 text-xs text-slate-500">
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-brand-500/50" />Motion score</span>
        <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-cyan-500" />Occupancy estimate</span>
      </div>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[560px] w-full">
          {[0, 0.5, 1].map((f) => (
            <line
              key={f}
              x1={pad.l}
              x2={W - pad.r}
              y1={pad.t + plotH * (1 - f)}
              y2={pad.t + plotH * (1 - f)}
              stroke="currentColor"
              opacity={0.1}
            />
          ))}
          <path d={motionArea} fill="var(--color-brand-500)" opacity={0.25} />
          <path d={occLine} fill="none" stroke="#06b6d4" strokeWidth={2} />
          {points
            .filter((_, i) => i % Math.ceil(points.length / 8) === 0)
            .map((p) => {
              const i = points.indexOf(p);
              return (
                <text
                  key={p.ts}
                  x={x(i)}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize={10}
                  fill="currentColor"
                  opacity={0.55}
                >
                  {new Date(p.ts).getHours()}:00
                </text>
              );
            })}
          <text x={pad.l - 6} y={pad.t + 10} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.55}>1.0</text>
          <text x={W - pad.r + 6} y={pad.t + 10} fontSize={10} fill="#06b6d4">{maxOcc}</text>
          <text x={W - pad.r + 6} y={pad.t + plotH} fontSize={10} fill="#06b6d4">0</text>
        </svg>
      </div>
    </Panel>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="text-center">
      <div className="text-3xl font-bold text-cyan-500">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{label}</div>
    </div>
  );
}
