import { useState } from "react";
import type { ModelInfo, TrainingJob } from "@wisense/shared";
import { hasPermission } from "@wisense/shared";
import { post } from "../../lib/api";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";
import { authStore } from "../auth/authStore";

export function TrainingPage() {
  const { data: jobs } = usePoll<TrainingJob[]>("/training/jobs", 1000);
  const { data: models } = usePoll<ModelInfo[]>("/training/models", 3000);
  const [config, setConfig] = useState({
    epochs: 100,
    batchSize: 32,
    learningRate: 0.0003,
    earlyStopPatience: 15,
  });
  const [error, setError] = useState<string | null>(null);
  const user = authStore.getUser();
  const canTrain = !!user && hasPermission(user.role, "analytics.advanced");
  const active = jobs?.find((j) => j.status === "training" || j.status === "recording");

  async function startTraining() {
    setError(null);
    try {
      await post("/training/jobs", config);
    } catch (e) {
      setError(e instanceof Error ? e.message : "failed to start");
    }
  }

  const field = (label: string, key: keyof typeof config, step = 1) => (
    <label className="flex items-center justify-between gap-4 text-sm">
      <span className="text-slate-500">{label}</span>
      <input
        type="number"
        step={step}
        value={config[key]}
        onChange={(e) => setConfig({ ...config, [key]: Number(e.target.value) })}
        className="w-32 rounded-md border border-slate-300 bg-transparent px-2 py-1 text-right font-mono text-sm dark:border-slate-700"
      />
    </label>
  );

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Model Training</h1>
      <p className="mb-6 text-sm text-slate-500">
        Record CSI data, train pose estimation models, and manage model artifacts.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Training">
          <div className="mb-4 flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                active ? "bg-brand-600/15 text-brand-600" : "bg-slate-500/15 text-slate-500"
              }`}
            >
              {active ? `${active.status.toUpperCase()} · epoch ${active.currentEpoch}/${active.config.epochs}` : "IDLE"}
            </span>
          </div>

          {active && (
            <div className="mb-4">
              <Meter value={active.progressPct / 100} />
              <p className="mt-1 text-xs text-slate-400">
                {active.progressPct.toFixed(0)}% · loss {active.loss ?? "–"}
              </p>
            </div>
          )}

          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Training configuration
          </h3>
          <div className="space-y-2">
            {field("Epochs", "epochs")}
            {field("Batch Size", "batchSize")}
            {field("Learning Rate", "learningRate", 0.0001)}
            {field("Early Stop Patience", "earlyStopPatience")}
          </div>

          {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

          <div className="mt-4 flex gap-2">
            <button
              onClick={startTraining}
              disabled={!canTrain || !!active}
              title={canTrain ? "" : "Requires Analyst or Admin role"}
              className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              Start Training
            </button>
            <button disabled className="rounded-md border border-slate-300 px-4 py-2 text-sm opacity-50 dark:border-slate-700" title="TODO: CSI recording flow">
              Start Recording
            </button>
          </div>
        </Panel>

        <Panel title={`Model Library (${models?.length ?? 0})`}>
          {models && models.length > 0 ? (
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-1">Model</th>
                  <th className="py-1">Metric</th>
                  <th className="py-1">Size</th>
                  <th className="py-1">Created</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-2 font-mono">{m.name}</td>
                    <td className="py-2">{m.metric}</td>
                    <td className="py-2">{m.sizeKb} KB</td>
                    <td className="py-2">{new Date(m.createdAt).toLocaleTimeString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="py-8 text-center text-sm text-slate-400">
              No models found. Train a model to populate the library.
            </p>
          )}
        </Panel>
      </div>

      {jobs && jobs.length > 0 && (
        <Panel title="Job history" className="mt-4">
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase text-slate-500">
              <tr>
                <th className="py-1">Job</th>
                <th className="py-1">Status</th>
                <th className="py-1">Progress</th>
                <th className="py-1">Loss</th>
                <th className="py-1">Started</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-2 font-mono">{j.id}</td>
                  <td className="py-2 capitalize">{j.status}</td>
                  <td className="py-2">{j.progressPct.toFixed(0)}%</td>
                  <td className="py-2 font-mono">{j.loss ?? "–"}</td>
                  <td className="py-2">{new Date(j.startedAt).toLocaleTimeString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
