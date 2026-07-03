import { useEffect, useRef } from "react";
import type { SensingLive } from "@wisense/shared";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";

export function SensingPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { data } = usePoll<SensingLive>("/sensing/live", 1000);

  // Floor heatmap: intensity grid -> blue..green..yellow..white blob.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !data) return;
    const ctx = canvas.getContext("2d")!;
    const { width: w, height: h } = canvas;
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, w, h);

    const rows = data.heatmap.length;
    const cols = data.heatmap[0]?.length ?? 0;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = data.heatmap[r][c];
        ctx.fillStyle = heatColor(v);
        ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
      }
    }
    // grid lines for the "floor" look
    ctx.strokeStyle = "rgba(59,130,246,0.25)";
    ctx.lineWidth = 1;
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * ch);
      ctx.lineTo(w, r * ch);
      ctx.stroke();
    }
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, h);
      ctx.stroke();
    }
  }, [data]);

  return (
    <div>
      <h1 className="mb-2 text-2xl font-bold">Live WiFi Sensing</h1>
      <div className="mb-4 rounded-md border border-red-400/40 bg-red-500/10 px-4 py-2 text-center text-xs font-semibold tracking-wider text-red-500">
        {data?.connection === "simulated" ? "SIMULATED — LOCAL MOCK FEED" : "LIVE FEED"}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <canvas ref={canvasRef} width={640} height={420} className="w-full rounded-lg" />
        </Panel>

        <div className="space-y-4">
          <Panel title="Connection">
            <span className="text-sm font-medium capitalize">{data?.connection ?? "–"}</span>
            <span className="ml-2 text-xs text-slate-400">{data?.nodeCount ?? 0} node(s)</span>
          </Panel>

          <Panel title="RSSI">
            <div className="font-mono text-3xl font-bold text-cyan-500">
              {data ? `${data.rssiDbm.toFixed(1)} dBm` : "–"}
            </div>
          </Panel>

          <Panel title="Signal Features">
            <dl className="space-y-3 text-xs">
              <Feature label="Variance" value={data?.features.variance ?? 0} max={2.5} color="bg-cyan-500" />
              <Feature label="Motion Band" value={data?.features.motionBand ?? 0} max={1} color="bg-red-500" />
              <Feature label="Breathing Band" value={data?.features.breathingBand ?? 0} max={0.5} color="bg-purple-500" />
              <Feature label="Spectral Power" value={data?.features.spectralPower ?? 0} max={0.6} color="bg-pink-500" />
            </dl>
          </Panel>

          <Panel title="Classification">
            <div className="rounded-md border border-cyan-500/50 bg-cyan-500/10 py-3 text-center font-mono text-lg font-bold tracking-wider text-cyan-500">
              {data?.classification ?? "–"}
            </div>
            <div className="mt-3 flex items-center gap-2 text-xs">
              <span className="text-slate-500">Confidence</span>
              <div className="flex-1">
                <Meter value={(data?.confidencePct ?? 0) / 100} color="bg-green-500" />
              </div>
              <span>{data?.confidencePct ?? 0}%</span>
            </div>
          </Panel>

          <Panel title="About this data">
            <p className="text-xs text-slate-400">
              Metrics are mock-computed in the API's sensing module, matching
              the shapes real WiFi Channel State Information (CSI) features
              will use when hardware nodes are connected via POST /ingest/events.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Feature({ label, value, max, color }: { label: string; value: number; max: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between">
        <dt className="text-slate-500">{label}</dt>
        <dd className="font-mono">{value.toFixed(3)}</dd>
      </div>
      <Meter value={value / max} color={color} />
    </div>
  );
}

function heatColor(v: number): string {
  // 0 -> deep blue, 0.4 -> green, 0.7 -> yellow, 1 -> white-hot
  if (v < 0.1) return `rgb(2, 6, ${40 + v * 400})`;
  if (v < 0.4) return `rgb(${v * 80}, ${80 + v * 300}, ${160 - v * 200})`;
  if (v < 0.7) return `rgb(${(v - 0.4) * 700}, ${200 + (v - 0.4) * 120}, 40)`;
  return `rgb(255, 255, ${(v - 0.7) * 700})`;
}
