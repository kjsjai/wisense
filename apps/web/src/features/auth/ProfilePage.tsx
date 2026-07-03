import { useState, type FormEvent } from "react";
import type { User } from "@wisense/shared";
import { patch, post } from "../../lib/api";
import { Panel } from "../../components/Panel";
import { authStore } from "./authStore";

/** Profile: edit name/theme preference, change password. */
export function ProfilePage() {
  const [user, setUser] = useState(authStore.getUser());
  const [name, setName] = useState(user?.name ?? "");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProfileMsg(null);
    try {
      const updated = await patch<User>("/auth/me", { name });
      // Keep the in-memory user in sync so the sidebar updates immediately.
      authStore.setSession(authStore.getAccessToken() ?? "", updated);
      setUser(updated);
      setProfileMsg("Profile saved.");
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setPwMsg(null);
    try {
      await post("/auth/change-password", { currentPassword: current, newPassword: next });
      setCurrent("");
      setNext("");
      setPwMsg({ ok: true, text: "Password changed. Other sessions were signed out." });
    } catch (err) {
      setPwMsg({ ok: false, text: err instanceof Error ? err.message : "Failed to change password" });
    } finally {
      setBusy(false);
    }
  }

  const input =
    "mb-3 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700";

  return (
    <div className="max-w-lg space-y-4">
      <h1 className="text-2xl font-bold">Profile</h1>

      <Panel title="Account">
        <form onSubmit={saveProfile}>
          <label className="mb-1 block text-sm font-medium">Name</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={input} />
          <dl className="mb-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium">{user?.email}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Role</dt>
              <dd className="font-medium capitalize">{user?.role}</dd>
            </div>
          </dl>
          {profileMsg && <p className="mb-3 text-sm text-green-600">{profileMsg}</p>}
          <button type="submit" disabled={busy}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            Save
          </button>
        </form>
      </Panel>

      <Panel title="Change password">
        <form onSubmit={changePassword}>
          <label className="mb-1 block text-sm font-medium">Current password</label>
          <input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)} className={input} />
          <label className="mb-1 block text-sm font-medium">New password</label>
          <input type="password" required minLength={10} value={next} onChange={(e) => setNext(e.target.value)}
            className={input} placeholder="min 10 chars, uppercase + digit + symbol" />
          {pwMsg && (
            <p className={`mb-3 text-sm ${pwMsg.ok ? "text-green-600" : "text-red-500"}`}>{pwMsg.text}</p>
          )}
          <button type="submit" disabled={busy}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            Change password
          </button>
        </form>
      </Panel>
    </div>
  );
}
