import { useEffect, useState, type FormEvent } from "react";
import type { SystemConfig } from "@wisense/shared";
import { get, put } from "../../lib/api";
import { Panel } from "../../components/Panel";

export function SystemConfigPanel() {
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get<SystemConfig>("/settings/config").then(setConfig).catch((e) => setError(e.message));
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!config) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setConfig(await put<SystemConfig>("/settings/config", config));
      setMessage("Configuration saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  if (!config) return <Panel title="System configuration">{error ?? "Loading…"}</Panel>;

  return (
    <Panel title="System configuration">
      <form onSubmit={save} className="space-y-4 text-sm">
        <label className="flex items-center justify-between gap-4">
          <span>
            Event retention (days)
            <span className="block text-xs text-slate-400">older sensing events are deleted automatically</span>
          </span>
          <input
            type="number" min={1} max={3650}
            value={config.eventRetentionDays}
            onChange={(e) => setConfig({ ...config, eventRetentionDays: Number(e.target.value) })}
            className="w-24 rounded-md border border-slate-300 bg-transparent px-2 py-1 text-right dark:border-slate-700"
          />
        </label>

        <label className="flex items-center justify-between gap-4">
          <span>
            Detection sensitivity
            <span className="block text-xs text-slate-400">0 = conservative, 1 = sensitive</span>
          </span>
          <span className="flex items-center gap-2">
            <input
              type="range" min={0} max={1} step={0.05}
              value={config.detectionSensitivity}
              onChange={(e) => setConfig({ ...config, detectionSensitivity: Number(e.target.value) })}
            />
            <span className="w-10 text-right font-mono">{config.detectionSensitivity.toFixed(2)}</span>
          </span>
        </label>

        <label className="flex items-center justify-between gap-4">
          <span>
            AI analytics service
            <span className="block text-xs text-slate-400">VPS only — local mode always uses the built-in provider</span>
          </span>
          <input
            type="checkbox"
            checked={config.aiServiceEnabled}
            onChange={(e) => setConfig({ ...config, aiServiceEnabled: e.target.checked })}
          />
        </label>

        {error && <p className="text-red-500">{error}</p>}
        {message && <p className="text-green-600">{message}</p>}
        <button type="submit" disabled={busy}
          className="rounded-md bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          Save configuration
        </button>
      </form>
    </Panel>
  );
}
