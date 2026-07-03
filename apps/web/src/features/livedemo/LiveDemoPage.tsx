import { useEffect, useRef, useState } from "react";
import type { PoseFrame } from "@wisense/shared";
import { post } from "../../lib/api";
import { usePoll } from "../../lib/usePoll";
import { Panel } from "../../components/Panel";

const SKELETON: [number, number][] = [
  [0, 1], [0, 2], [1, 3], [2, 4],          // head
  [5, 6], [5, 7], [7, 9], [6, 8], [8, 10], // arms
  [5, 11], [6, 12], [11, 12],              // torso
  [11, 13], [13, 15], [12, 14], [14, 16],  // legs
];

export function LiveDemoPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [busy, setBusy] = useState(false);
  const { data: frame } = usePoll<PoseFrame>("/pose/live", 300);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frame) return;
    const ctx = canvas.getContext("2d")!;
    const { width: w, height: h } = canvas;
    ctx.fillStyle = "#0b1120";
    ctx.fillRect(0, 0, w, h);

    for (const person of frame.persons) {
      const pts = person.keypoints;
      ctx.strokeStyle = "#22d3ee";
      ctx.lineWidth = 2;
      for (const [a, b] of SKELETON) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x * w, pts[a].y * h);
        ctx.lineTo(pts[b].x * w, pts[b].y * h);
        ctx.stroke();
      }
      for (const kp of pts) {
        ctx.fillStyle = kp.confidence > 0.8 ? "#4ade80" : "#facc15";
        ctx.beginPath();
        ctx.arc(kp.x * w, kp.y * h, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (frame.persons.length === 0) {
      ctx.fillStyle = "#475569";
      ctx.font = "14px monospace";
      ctx.textAlign = "center";
      ctx.fillText(
        frame.running ? "waiting for first frame…" : "detection stopped — press Start Detection",
        w / 2,
        h / 2,
      );
    }
  }, [frame]);

  async function setRunning(run: boolean) {
    setBusy(true);
    await post(run ? "/pose/start" : "/pose/stop").catch(() => undefined);
    setBusy(false);
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Live Human Pose Detection</h1>
        <div className="flex items-center gap-3">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              frame?.running
                ? "bg-green-500/15 text-green-600"
                : "bg-slate-500/15 text-slate-500"
            }`}
          >
            {frame?.running ? `RUNNING · ${frame.fps} FPS` : "READY"}
          </span>
          <button
            onClick={() => setRunning(true)}
            disabled={busy || frame?.running}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Start Detection
          </button>
          <button
            onClick={() => setRunning(false)}
            disabled={busy || !frame?.running}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-slate-700"
          >
            Stop
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <canvas
            ref={canvasRef}
            width={720}
            height={480}
            className="w-full rounded-lg bg-slate-950"
          />
        </Panel>
        <div className="space-y-4">
          <Panel title="Performance Metrics">
            <dl className="space-y-2 text-sm">
              <Row k="Connection" v={frame ? "Simulated" : "–"} />
              <Row k="Persons" v={String(frame?.persons.length ?? 0)} />
              <Row k="FPS" v={String(frame?.fps ?? 0)} />
              <Row k="Last update" v={frame ? new Date(frame.ts).toLocaleTimeString() : "–"} />
            </dl>
          </Panel>
          <Panel title="Model Control">
            <p className="text-sm text-slate-500">
              Model: <span className="font-mono">signal-derived (mock)</span>
            </p>
            <p className="mt-2 text-xs text-slate-400">
              TODO(impl): model selection + load, once the training module
              produces real .rvf artifacts.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-slate-500">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}
