"use client";

import { useState } from "react";
import { PageContainer } from "@/components/layouts/page-container";

const reports = [
  { title: "Attendance CSV", path: "attendance", ext: "csv" },
  { title: "Leave CSV", path: "leave", ext: "csv" },
  { title: "Payroll CSV", path: "payroll", ext: "csv" },
  { title: "Employee summary CSV", path: "employee_summary", ext: "csv" },
  { title: "Complete monthly CSV", path: "complete_monthly_report", ext: "csv" },
  { title: "Attendance Excel", path: "attendance/excel", ext: "xlsx" },
] as const;
export default function ReportsPage() {
  const now = new Date(); const [month, setMonth] = useState(now.getMonth() + 1); const [year, setYear] = useState(now.getFullYear()); const [busy, setBusy] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  async function download(report: typeof reports[number]) { setBusy(report.path); setError(null); try { if (month < 1 || month > 12 || year < 1 || year > 9999) throw new Error("Enter a valid month and year"); const response = await fetch(`/api/v1/admin/reports/${report.path}?month=${month}&year=${year}`, { credentials: "same-origin", cache: "no-store" }); if (!response.ok) { const result = await response.json().catch(() => null); throw new Error(result?.message || `Report unavailable (${response.status})`); } const blob = await response.blob(); const url = URL.createObjectURL(blob); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${report.path.replaceAll("/", "_")}_${month}_${year}.${report.ext}`; document.body.append(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url); } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to download report"); } finally { setBusy(null); } }
  return <PageContainer><p className="text-xs font-bold uppercase tracking-widest text-primary">Analytics</p><h1 className="mb-5 text-3xl font-bold">Reports and exports</h1><div className="mb-5 flex flex-wrap gap-3 rounded-xl border bg-card p-4"><label className="text-sm">Month<input type="number" min="1" max="12" value={month} onChange={(event) => setMonth(Number(event.target.value))} className="mt-1 block w-24 rounded-lg border px-3 py-2" /></label><label className="text-sm">Year<input type="number" min="1" max="9999" value={year} onChange={(event) => setYear(Number(event.target.value))} className="mt-1 block w-28 rounded-lg border px-3 py-2" /></label></div>{error && <p role="alert" className="mb-4 text-destructive">{error}</p>}<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{reports.map((report) => <section key={report.path} className="rounded-xl border bg-card p-5"><h2 className="text-lg font-semibold">{report.title}</h2><p className="mt-2 text-sm text-muted-foreground">{month}/{year} · {report.ext.toUpperCase()}</p><button disabled={!!busy} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50" onClick={() => void download(report)}>{busy === report.path ? "Preparing…" : "Download"}</button></section>)}</div></PageContainer>;
}
