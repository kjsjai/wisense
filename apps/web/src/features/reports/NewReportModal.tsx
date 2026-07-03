import { useEffect, useState, type FormEvent } from "react";
import type { DeviceType, ReportType, Zone } from "@wisense/shared";
import { DEVICE_TYPES, REPORT_TYPES } from "@wisense/shared";
import { get, post } from "../../lib/api";

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
}

/** New-report wizard: type, date range, zones, device types. */
export function NewReportModal({ onClose, onCreated }: Props) {
  const [zones, setZones] = useState<Zone[]>([]);
  const [name, setName] = useState("");
  const [type, setType] = useState<ReportType>("occupancy-summary");
  const [from, setFrom] = useState(isoDaysAgo(7));
  const [to, setTo] = useState(isoDaysAgo(0));
  const [zoneIds, setZoneIds] = useState<string[]>([]);
  const [deviceTypes, setDeviceTypes] = useState<DeviceType[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get<{ zones: Zone[] }>("/sensors").then((r) => setZones(r.zones)).catch(() => undefined);
  }, []);

  function toggle<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/reports", {
        name: name || `${REPORT_TYPES.find((t) => t.value === type)?.label} ${from} – ${to}`,
        type,
        filters: {
          from,
          to,
          ...(zoneIds.length ? { zoneIds } : {}),
          ...(deviceTypes.length ? { deviceTypes } : {}),
          ...(type === "presence-audit" ? { hours: { from: "20:00", to: "06:00" } } : {}),
        },
      });
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create report");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-4 text-lg font-bold">New report</h2>

        <label className="mb-1 block text-sm font-medium">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="(auto-generated if empty)"
          className="mb-3 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
        />

        <label className="mb-1 block text-sm font-medium">Type</label>
        <select
          value={type}
          onChange={(e) => setType(e.target.value as ReportType)}
          className="mb-1 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          {REPORT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        {type === "presence-audit" && (
          <p className="mb-2 text-xs text-slate-400">Audits after-hours presence (20:00–06:00).</p>
        )}

        <div className="mb-3 mt-2 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-sm font-medium">From</label>
            <input type="date" required value={from} onChange={(e) => setFrom(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium">To</label>
            <input type="date" required value={to} onChange={(e) => setTo(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
          </div>
        </div>

        <label className="mb-1 block text-sm font-medium">Zones <span className="font-normal text-slate-400">(none = all)</span></label>
        <div className="mb-3 flex flex-wrap gap-2">
          {zones.map((z) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setZoneIds(toggle(zoneIds, z.id))}
              className={`rounded-full border px-3 py-1 text-xs ${
                zoneIds.includes(z.id)
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-slate-300 text-slate-500 dark:border-slate-700"
              }`}
            >
              {z.name}
            </button>
          ))}
        </div>

        <label className="mb-1 block text-sm font-medium">Device types <span className="font-normal text-slate-400">(none = all)</span></label>
        <div className="mb-4 flex flex-wrap gap-2">
          {DEVICE_TYPES.map((d) => (
            <button
              key={d.value}
              type="button"
              onClick={() => setDeviceTypes(toggle(deviceTypes, d.value as DeviceType))}
              className={`rounded-full border px-3 py-1 text-xs ${
                deviceTypes.includes(d.value as DeviceType)
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-slate-300 text-slate-500 dark:border-slate-700"
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {error && <p className="mb-3 text-sm text-red-500">{error}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">
            Cancel
          </button>
          <button type="submit" disabled={busy}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            {busy ? "Creating…" : "Create report"}
          </button>
        </div>
      </form>
    </div>
  );
}
