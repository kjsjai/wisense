import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Paginated, Role, User } from "@wisense/shared";
import { del, get, patch, post } from "../../lib/api";
import { Panel } from "../../components/Panel";
import { authStore } from "../auth/authStore";

const ROLES: Role[] = ["admin", "analyst", "viewer"];

export function UserManagementPanel() {
  const [users, setUsers] = useState<User[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const me = authStore.getUser();

  const load = useCallback(() => {
    get<Paginated<User>>("/users?page=1&pageSize=100")
      .then((r) => setUsers(r.data))
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function action(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    }
  }

  return (
    <Panel title="User management">
      {error && <p className="mb-3 text-sm text-red-500">{error}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="py-1 pr-3">User</th>
              <th className="py-1 pr-3">Role</th>
              <th className="py-1 pr-3">Status</th>
              <th className="py-1">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-slate-200 dark:border-slate-800">
                <td className="py-2 pr-3">
                  <div className="font-medium">{u.name}</div>
                  <div className="text-xs text-slate-400">{u.email}</div>
                </td>
                <td className="py-2 pr-3">
                  <select
                    value={u.role}
                    disabled={u.id === me?.id}
                    onChange={(e) => action(() => patch(`/users/${u.id}`, { role: e.target.value }))}
                    className="rounded-md border border-slate-300 bg-transparent px-2 py-1 text-xs capitalize dark:border-slate-700 dark:bg-slate-900"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td className="py-2 pr-3">
                  <span className={`text-xs font-semibold ${u.status === "active" ? "text-green-600" : "text-red-500"}`}>
                    {u.status}
                  </span>
                </td>
                <td className="py-2">
                  <div className="flex gap-2">
                    {u.id !== me?.id && (
                      <>
                        <button
                          onClick={() =>
                            action(() =>
                              patch(`/users/${u.id}`, {
                                status: u.status === "active" ? "disabled" : "active",
                              }),
                            )
                          }
                          className="rounded border border-slate-300 px-2 py-0.5 text-xs dark:border-slate-700"
                        >
                          {u.status === "active" ? "Disable" : "Enable"}
                        </button>
                        <button
                          onClick={() => {
                            if (confirm(`Delete ${u.email}?`)) action(() => del(`/users/${u.id}`));
                          }}
                          className="rounded border border-red-400 px-2 py-0.5 text-xs text-red-500"
                        >
                          Delete
                        </button>
                      </>
                    )}
                    {u.id === me?.id && <span className="text-xs text-slate-400">(you)</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <button
        onClick={() => setShowCreate(true)}
        className="mt-4 rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Add user
      </button>

      {showCreate && (
        <CreateUserModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      )}
    </Panel>
  );
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("viewer");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/users", { email, name, role, password });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user");
    } finally {
      setBusy(false);
    }
  }

  const input =
    "mb-3 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="mb-4 text-lg font-bold">Add user</h2>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={input} />
        <label className="mb-1 block text-sm font-medium">Name</label>
        <input required value={name} onChange={(e) => setName(e.target.value)} className={input} />
        <label className="mb-1 block text-sm font-medium">Role</label>
        <select value={role} onChange={(e) => setRole(e.target.value as Role)}
          className="mb-3 w-full rounded-md border border-slate-300 bg-transparent px-3 py-2 text-sm capitalize dark:border-slate-700 dark:bg-slate-900">
          {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <label className="mb-1 block text-sm font-medium">Initial password</label>
        <input type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)}
          className={input} placeholder="min 10 chars" />
        {error && <p className="mb-3 text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose}
            className="rounded-md border border-slate-300 px-4 py-2 text-sm dark:border-slate-700">Cancel</button>
          <button type="submit" disabled={busy}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
            {busy ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
