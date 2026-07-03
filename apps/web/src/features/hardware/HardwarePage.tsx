import type { CsiSnapshot, HardwareConfig } from "@wisense/shared";
import { hasPermission } from "@wisense/shared";
import { patch } from "../../lib/api";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";
import { authStore } from "../auth/authStore";

export function HardwarePage() {
  const { data: config } = usePoll<HardwareConfig>("/hardware/config", 2000);
  const { data: csi } = usePoll<CsiSnapshot>("/hardware/csi", 1000);
  const user = authStore.getUser();
  const canToggle = !!user && hasPermission(user.role, "analytics.advanced");

  async function toggle(id: string, active: boolean) {
    if (!canToggle) return;
    await patch(`/hardware/antennas/${id}`, { active: !active }).catch(() => undefined);
  }

  const tx = config?.antennas.filter((a) => a.kind === "tx") ?? [];
  const rx = config?.antennas.filter((a) => a.kind === "rx") ?? [];

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Hardware Configuration</h1>
      <p className="mb-6 text-sm text-slate-500">
        3×3 antenna array — {canToggle ? "click antennas to toggle their state" : "read-only view"}
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Antenna Array">
          <div className="grid grid-cols-3 place-items-center gap-4 py-4">
            {[...tx, ...rx].map((a) => (
              <button
                key={a.id}
                onClick={() => toggle(a.id, a.active)}
                disabled={!canToggle}
                title={`${a.id} — ${a.active ? "active" : "inactive"}`}
                className={`flex h-16 w-16 items-center justify-center rounded-full border-2 text-xs font-bold transition
                  ${a.kind === "tx"
                    ? "border-cyan-500 " + (a.active ? "bg-cyan-500/80 text-white" : "bg-transparent text-cyan-600")
                    : "border-orange-500 " + (a.active ? "bg-orange-500/80 text-white" : "bg-transparent text-orange-500")}
                  ${canToggle ? "cursor-pointer hover:scale-105" : "cursor-default"}`}
              >
                {a.id}
              </button>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-4 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
            <span>
              <span className="mr-1 inline-block h-3 w-3 rounded-full bg-cyan-500" />
              Transmitters ({tx.filter((a) => a.active).length}/{tx.length})
            </span>
            <span>
              <span className="mr-1 inline-block h-3 w-3 rounded-full bg-orange-500" />
              Receivers ({rx.filter((a) => a.active).length}/{rx.length})
            </span>
            <span className="ml-auto font-medium text-brand-600">
              Signal quality: {config?.signalQualityPct ?? "–"}%
            </span>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="WiFi Configuration">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              {config && (
                <>
                  <ConfigItem label="Frequency" value={`${(config.frequencyMhz / 1000).toFixed(1)} GHz ± ${config.bandwidthMhz / 2} MHz`} />
                  <ConfigItem label="Subcarriers" value={String(config.subcarriers)} />
                  <ConfigItem label="Sampling Rate" value={`${config.samplingRateHz} Hz`} />
                  <ConfigItem label="Total Cost" value={`$${config.totalCostUsd}`} />
                </>
              )}
            </dl>
          </Panel>

          <Panel title="Real-time CSI Data">
            <div className="space-y-3 text-sm">
              <div>
                <div className="mb-1 flex justify-between">
                  <span>Amplitude</span>
                  <span className="font-mono text-cyan-600">{csi?.amplitude.toFixed(2) ?? "–"}</span>
                </div>
                <Meter value={csi?.amplitude ?? 0} color="bg-cyan-500" />
              </div>
              <div>
                <div className="mb-1 flex justify-between">
                  <span>Phase</span>
                  <span className="font-mono text-orange-500">{csi ? `${csi.phaseRad.toFixed(2)} rad` : "–"}</span>
                </div>
                <Meter value={csi ? (csi.phaseRad + 1) / 4 : 0} color="bg-orange-500" />
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function ConfigItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-1 text-lg font-bold">{value}</dd>
    </div>
  );
}
