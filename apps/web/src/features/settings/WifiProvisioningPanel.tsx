import { useState, type FormEvent } from "react";
import type { WifiProvisioning } from "@wisense/shared";
import { post, put } from "../../lib/api";
import { usePoll } from "../../lib/usePoll";
import { Panel, Meter } from "../../components/Panel";

const STATE_STYLE: Record<string, string> = {
  connected: "bg-green-500/15 text-green-600",
  connecting: "bg-amber-500/15 text-amber-500",
  scanning: "bg-amber-500/15 text-amber-500",
  failed: "bg-red-500/15 text-red-500",
  idle: "bg-slate-500/15 text-slate-500",
  unconfigured: "bg-slate-500/15 text-slate-400",
};

/**
 * Wi-Fi provisioning for the Arduino Nano ESP32 sensing node: enter the
 * router's SSID + password, save, then Connect. Status polls live while
 * the (mock) device scans, authenticates, and joins the network.
 */
export function WifiProvisioningPanel() {
  const { data: status } = usePoll<WifiProvisioning>("/settings/wifi", 1500);
  const [ssid, setSsid] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const inProgress = status?.state === "scanning" || status?.state === "connecting";

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await put("/settings/wifi", { ssid, password });
      setMessage("Credentials saved. Press Connect to join the network.");
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  async function action(path: "connect" | "disconnect") {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await post(`/settings/wifi/${path}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Wi-Fi Provisioning — Sensing Node">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="text-sm">
          <div className="font-medium">{status?.deviceModel ?? "Arduino Nano ESP32"}</div>
          <div className="text-xs text-slate-400">
            {status?.ssid ? (
              <>network: <span className="font-mono">{status.ssid}</span></>
            ) : (
              "no network configured"
            )}
          </div>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold uppercase ${
            STATE_STYLE[status?.state ?? "unconfigured"]
          }`}
        >
          {status?.state ?? "…"}
        </span>
      </div>

      {status?.detail && <p className="mb-3 text-xs text-slate-400">{status.detail}</p>}

      {status?.state === "connected" && (
        <div className="mb-4 space-y-2 rounded-lg border border-green-500/30 bg-green-500/5 p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">IP address</span>
            <span className="font-mono">{status.ip}</span>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-slate-500">Signal</span>
            <div className="flex flex-1 items-center gap-2">
              <Meter
                value={status.rssiDbm ? Math.max(0, (status.rssiDbm + 90) / 60) : 0}
                color="bg-green-500"
              />
              <span className="font-mono text-xs">{status.rssiDbm} dBm</span>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={save} className="space-y-3">
        <div>
          <label className="mb-1 block text-sm font-medium">Router SSID</label>
          <input
            required
            maxLength={32}
            value={ssid}
            onChange={(e) => setSsid(e.target.value)}
            placeholder={status?.ssid ?? "MyHomeWiFi"}
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium">
            Password{" "}
            {status?.passwordSet && (
              <span className="font-normal text-slate-400">(saved — enter again to change)</span>
            )}
          </label>
          <input
            required
            type="password"
            minLength={8}
            maxLength={63}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700"
          />
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}
        {message && <p className="text-sm text-green-600">{message}</p>}

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            Save credentials
          </button>
          <button
            type="button"
            onClick={() => action("connect")}
            disabled={busy || inProgress || !status?.passwordSet}
            title={status?.passwordSet ? "" : "Save credentials first"}
            className="rounded-md border border-green-600 px-4 py-2 text-sm font-semibold text-green-600 hover:bg-green-600/10 disabled:opacity-50"
          >
            {inProgress ? "Connecting…" : "Connect"}
          </button>
          {status?.state === "connected" && (
            <button
              type="button"
              onClick={() => action("disconnect")}
              disabled={busy}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm disabled:opacity-50 dark:border-slate-700"
            >
              Disconnect
            </button>
          )}
        </div>
      </form>

      <p className="mt-4 text-xs text-slate-400">
        The node scans for the configured SSID and joins the strongest access
        point broadcasting it. Local mode simulates the device; with real
        hardware the same flow pushes credentials to the ESP32 (roadmap M5).
        The password is stored on the server and never shown again.
      </p>
    </Panel>
  );
}
