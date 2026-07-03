import { useEffect, useRef, useState } from "react";
import type { FusionStatus } from "@wisense/shared";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";

export function PoseFusionPage() {
  const [mode, setMode] = useState<"dual" | "csi-only">("dual");
  const { data } = usePoll<FusionStatus>(`/pose/fusion?mode=${mode}`, 1000);
  const stripRef = useRef<HTMLCanvasElement>(null);

  // CSI amplitude heatmap strip (subcarrier x time).
  useEffect(() => {
    const canvas = stripRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext("2d")!;
    const rows = data.csiAmplitudeStrip.length;
    const cols = data.csiAmplitudeStrip[0]?.length ?? 0;
    const cw = canvas.width / cols;
    const ch = canvas.height / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = data.csiAmplitudeStrip[r][c];
        ctx.fillStyle = `rgb(${Math.round(v * 250)}, ${Math.round(v * 120)}, ${Math.round(60 + (1 - v) * 140)})`;
        ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
      }
    }
  }, [data]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Pose Fusion</h1>
          <p className="text-sm text-slate-500">Dual-modal pose estimation — live video + WiFi CSI fusion</p>
        </div>
        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as "dual" | "csi-only")}
          className="rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="dual">Dual Mode (Video + CSI)</option>
          <option value="csi-only">CSI Only</option>
        </select>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="flex min-h-80 items-center justify-center lg:col-span-2">
          <div className="text-center">
            <p className="mb-1 font-mono text-sm font-bold tracking-widest text-green-500">
              {mode === "dual" ? "DUAL FUSION" : "CSI ONLY"}
            </p>
            <p className="mb-4 max-w-md text-sm text-slate-500">
              {mode === "dual"
                ? "Enable your webcam for live video pose estimation, or switch to CSI Only mode for WiFi-based sensing."
                : "WiFi-CSI-only sensing mode — no camera used."}
            </p>
            {mode === "dual" && (
              <button
                disabled
                title="TODO(impl): getUserMedia + on-device pose model"
                className="rounded-md bg-green-600 px-4 py-2 text-sm font-semibold text-white opacity-50"
              >
                Enable Camera (coming soon)
              </button>
            )}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Fusion Confidence">
            <dl className="space-y-3 text-xs">
              <Bar label="Video" pct={data?.videoConfidencePct ?? 0} color="bg-slate-400" />
              <Bar label="CSI" pct={data?.csiConfidencePct ?? 0} color="bg-amber-500" />
              <Bar label="Fused" pct={data?.fusedConfidencePct ?? 0} color="bg-green-500" />
            </dl>
            <p className="mt-2 text-xs text-slate-400">
              Cross-modal: <span className="font-mono text-green-500">{data?.crossModalScore.toFixed(3) ?? "–"}</span>
              {" · "}{data?.fps ?? 0} FPS
            </p>
          </Panel>

          <Panel title="CSI Amplitude Heatmap">
            <canvas ref={stripRef} width={280} height={90} className="w-full rounded" />
            <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-400">subcarrier → · time ↑</p>
          </Panel>

          <Panel title="RSSI Signal Strength">
            <div className="font-mono text-2xl font-bold text-green-500">
              {data ? `${data.rssiDbm.toFixed(0)} dBm` : "–"}
            </div>
            <Meter value={data ? Math.max(0, (data.rssiDbm + 90) / 60) : 0} color="bg-green-500" />
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Bar({ label, pct, color }: { label: string; pct: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between">
        <dt className="text-slate-500">{label}</dt>
        <dd className="font-mono">{pct}%</dd>
      </div>
      <Meter value={pct / 100} color={color} />
    </div>
  );
}
