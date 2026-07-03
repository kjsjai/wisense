import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import type { Paginated, Report } from "@wisense/shared";
import { hasPermission, REPORT_POLL_MS } from "@wisense/shared";
import { get } from "../../lib/api";
import { authStore } from "../auth/authStore";
import { NewReportModal } from "./NewReportModal";

const STATUS_STYLE: Record<string, string> = {
  completed: "bg-green-500/15 text-green-600",
  running: "bg-amber-500/15 text-amber-500",
  queued: "bg-slate-500/15 text-slate-500",
  failed: "bg-red-500/15 text-red-500",
};

export function ReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [showWizard, setShowWizard] = useState(false);
  const user = authStore.getUser();

  const load = useCallback(() => {
    get<Paginated<Report>>("/reports?page=1&pageSize=50&sort=-createdAt")
      .then((r) => setReports(r.data))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while any report is still generating.
  const pending = reports.some((r) => r.status === "queued" || r.status === "running");
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(load, REPORT_POLL_MS);
    return () => clearInterval(t);
  }, [pending, load]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Reports</h1>
        {user && hasPermission(user.role, "reports.create") && (
          <button
            onClick={() => setShowWizard(true)}
            className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            New report
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-100 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Type</th>
              <th className="px-4 py-2">Status</th>
              <th className="px-4 py-2">Created</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id} className="border-t border-slate-200 dark:border-slate-800">
                <td className="px-4 py-2">
                  <Link to={`/reports/${r.id}`} className="font-medium text-brand-600 hover:underline">
                    {r.name}
                  </Link>
                </td>
                <td className="px-4 py-2">{r.type}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLE[r.status] ?? ""}`}>
                    {r.status}
                  </span>
                </td>
                <td className="px-4 py-2">{new Date(r.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {reports.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-slate-400">
                  No reports yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showWizard && (
        <NewReportModal onClose={() => setShowWizard(false)} onCreated={load} />
      )}
    </div>
  );
}
