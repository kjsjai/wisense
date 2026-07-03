import { useEffect, useRef } from "react";
import type { SensingLive, VitalSigns } from "@wisense/shared";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";

export function ObservatoryPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { data: live } = usePoll<SensingLive>("/sensing/live", 1000);
  const { data: vitals } = usePoll<VitalSigns>("/sensing/vitals", 2000);

  // Wireframe "sensing sphere": concentric rings that pulse with presence.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !live) return;
    const ctx = canvas.getContext("2d")!;
    const { width: w, height: h } = canvas;
    const cx = w / 2;
    const cy = h * 0.42;
    ctx.fillStyle = "#010409";
    ctx.fillRect(0, 0, w, h);

    // floor grid
    ctx.strokeStyle = "rgba(34,211,238,0.12)";
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      ctx.beginPath();
      ctx.moveTo(w * 0.15 + t * w * 0.7, h * 0.62);
      ctx.lineTo(w * 0.05 + t * w * 0.9, h * 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.15, h * 0.62 + t * h * 0.33);
      ctx.lineTo(w * 0.95, h * 0.62 + t * h * 0.33);
      ctx.stroke();
    }

    const present = live.classification !== "ABSENT";
    const pulse = 1 + 0.04 * Math.sin(Date.now() / 300);
    for (let ring = 1; ring <= 4; ring++) {
      const r = ring * 42 * pulse;
      ctx.strokeStyle = present
        ? `rgba(59,130,246,${0.65 - ring * 0.12})`
        : `rgba(100,116,139,${0.4 - ring * 0.08})`;
      ctx.lineWidth = 1;
      // latitude ellipses to fake a wireframe sphere
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.ellipse(cx, cy + k * r * 0.18, r, r * Math.max(0.15, 1 - Math.abs(k) * 0.35), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (present) {
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [live]);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sensing Observatory</h1>
          <p className="text-sm text-slate-500">
            WiFi DensePose sensing observatory — presence, vitals, and signal state
          </p>
        </div>
        <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-500">
          DEMO · simulated feed
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-4">
        <Panel title="Vital Signs">
          <dl className="space-y-4 text-sm">
            <Vital label="Heart Rate" value={vitals?.heartRateBpm} unit="BPM" color="text-red-500" />
            <Vital label="Respiration" value={vitals?.respirationBpm} unit="BPM" color="text-green-500" />
            <div>
              <dt className="text-xs uppercase tracking-wide text-slate-500">Confidence</dt>
              <dd className="mt-1 font-mono text-2xl font-bold text-cyan-500">
                {vitals ? `${vitals.confidencePct}%` : "–"}
              </dd>
              <Meter value={(vitals?.confidencePct ?? 0) / 100} color="bg-cyan-500" />
            </div>
          </dl>
        </Panel>

        <Panel className="lg:col-span-2">
          <canvas ref={canvasRef} width={560} height={420} className="w-full rounded-lg" />
          <div className="mt-2 flex justify-center gap-4 text-xs text-slate-400">
            <span>● Human Pose Estimation</span>
            <span className="text-red-400">♥ Vital Sign Monitoring</span>
            <span className="text-blue-400">◉ Presence Detection</span>
          </div>
        </Panel>

        <Panel title="WiFi Signal">
          <dl className="space-y-2 text-sm">
            <Row k="RSSI" v={live ? `${live.rssiDbm.toFixed(0)} dBm` : "–"} />
            <Row k="Variance" v={live?.features.variance.toFixed(2) ?? "–"} />
            <Row k="Motion" v={live?.features.motionBand.toFixed(3) ?? "–"} />
            <Row k="Persons" v={live?.classification === "ABSENT" ? "0" : "1"} />
          </dl>
          <div
            className={`mt-4 rounded-md border py-2 text-center font-mono text-sm font-bold tracking-widest ${
              vitals?.presence === "PRESENT"
                ? "border-green-500/50 bg-green-500/10 text-green-500"
                : "border-slate-600/50 bg-slate-500/10 text-slate-400"
            }`}
          >
            {vitals?.presence ?? "–"}
          </div>
        </Panel>
      </div>
    </div>
  );
}

function Vital({ label, value, unit, color }: { label: string; value: number | null | undefined; unit: string; color: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className={`mt-1 font-mono text-2xl font-bold ${value == null ? "text-slate-500" : color}`}>
        {value == null ? "—" : value} <span className="text-xs font-normal text-slate-400">{unit}</span>
      </dd>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-slate-500">{k}</dt>
      <dd className="font-mono">{v}</dd>
    </div>
  );
}
