import { useEffect, useState } from "react";
import { useParams } from "react-router";
import type { Report } from "@wisense/shared";
import { api, get } from "../../lib/api";

/**
 * Report detail — summary, filters, CSV export button, PDF placeholder.
 * TODO(impl): poll while status is queued/running (REPORT_POLL_MS).
 */
export function ReportDetailPage() {
  const { id } = useParams();
  const [report, setReport] = useState<Report | null>(null);

  useEffect(() => {
    if (id) get<Report>(`/reports/${id}`).then(setReport).catch(() => setReport(null));
  }, [id]);

  if (!report) return <p className="text-slate-400">Loading…</p>;

  // Authenticated download: fetch with the bearer token, save as a blob
  // (a plain <a href> cannot carry the Authorization header).
  async function downloadCsv() {
    const csv = await api<string>(`/reports/${report!.id}/export?format=csv`);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `wisense-${report!.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-2xl">
      <h1 className="mb-2 text-2xl font-bold">{report.name}</h1>
      <p className="mb-6 text-sm text-slate-500">
        {report.type} · <span className="capitalize">{report.status}</span> ·{" "}
        {new Date(report.createdAt).toLocaleString()}
      </p>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-lg font-semibold">Summary</h2>
        <pre className="overflow-x-auto text-sm text-slate-600 dark:text-slate-300">
          {JSON.stringify(report.summary ?? {}, null, 2)}
        </pre>
      </div>

      <div className="flex gap-3">
        <button
          onClick={downloadCsv}
          disabled={report.status !== "completed"}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Export CSV
        </button>
        <button
          disabled
          title="PDF export is a placeholder in v1"
          className="rounded-md border border-slate-300 px-4 py-2 text-sm opacity-50 dark:border-slate-700"
        >
          Export PDF (coming soon)
        </button>
      </div>
    </div>
  );
}
