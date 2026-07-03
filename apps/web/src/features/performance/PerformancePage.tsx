import type { PerformanceReport } from "@wisense/shared";
import { usePoll } from "../../lib/usePoll";
import { Panel } from "../../components/Panel";

const SERIES = [
  { key: "wifiSameLayout", label: "WiFi (same layout)", color: "#22d3ee" },
  { key: "imageReference", label: "Image (reference)", color: "#fbbf24" },
  { key: "wifiDifferentLayout", label: "WiFi (different layout)", color: "#64748b" },
] as const;

export function PerformancePage() {
  const { data } = usePoll<PerformanceReport>("/pose/performance", 60_000);
  const rows = data?.rows ?? [];

  // SVG grouped bar chart, no chart library (architecture.md: no extra deps).
  const W = 720;
  const H = 360;
  const pad = { l: 40, r: 10, t: 10, b: 30 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const groupW = rows.length ? plotW / rows.length : 0;
  const barW = groupW / 4.5;
  const y = (v: number) => pad.t + plotH - (v / 100) * plotH;

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Performance Analysis</h1>

      <Panel title="DensePose performance comparison (AP metrics)">
        <div className="mb-3 flex flex-wrap gap-4 text-xs">
          {SERIES.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
        <div className="overflow-x-auto">
          <svg viewBox={`0 0 ${W} ${H}`} className="min-w-[560px] w-full">
            {[0, 20, 40, 60, 80, 100].map((v) => (
              <g key={v}>
                <line x1={pad.l} x2={W - pad.r} y1={y(v)} y2={y(v)} stroke="currentColor" opacity={0.12} />
                <text x={pad.l - 6} y={y(v) + 4} textAnchor="end" fontSize={10} fill="currentColor" opacity={0.5}>
                  {v}
                </text>
              </g>
            ))}
            {rows.map((row, i) => (
              <g key={row.metric}>
                {SERIES.map((s, j) => {
                  const v = row[s.key];
                  const x = pad.l + i * groupW + groupW / 2 + (j - 1) * (barW + 3) - barW / 2;
                  return (
                    <g key={s.key}>
                      <rect x={x} y={y(v)} width={barW} height={pad.t + plotH - y(v)} fill={s.color} rx={2} />
                      <title>{`${row.metric} · ${s.label}: ${v}`}</title>
                    </g>
                  );
                })}
                <text
                  x={pad.l + i * groupW + groupW / 2}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fill="currentColor"
                  opacity={0.7}
                >
                  {row.metric}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </Panel>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        {SERIES.map((s) => {
          const ap = rows.find((r) => r.metric === "AP");
          const ap50 = rows.find((r) => r.metric === "AP@50");
          return (
            <Panel key={s.key} title={s.label}>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-slate-500">Average Precision</dt>
                  <dd className="font-mono font-bold" style={{ color: s.color }}>
                    {ap ? `${ap[s.key].toFixed(1)}%` : "–"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-500">AP@50</dt>
                  <dd className="font-mono">{ap50 ? `${ap50[s.key].toFixed(1)}%` : "–"}</dd>
                </div>
              </dl>
            </Panel>
          );
        })}
      </div>

      {data && <p className="mt-4 text-sm text-slate-400">{data.notes}</p>}
    </div>
  );
}
