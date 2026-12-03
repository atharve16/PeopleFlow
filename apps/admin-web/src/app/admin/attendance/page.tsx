"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layouts/page-container";

type Attendance = { id: string; employeeCodeSnapshot: string; employeeNameSnapshot: string; workDate: string; attendanceStatus: string; totalWorkedMinutes: number; lateByMinutes: number; overtimeMinutes: number };
type AttendancePage = { content: Attendance[]; totalElements: number; totalPages: number };
type Filters = { employeeCode: string; status: string; fromDate: string; toDate: string };
const initial: Filters = { employeeCode: "", status: "", fromDate: "", toDate: "" };

export default function AttendancePage() {
  const [draft, setDraft] = useState<Filters>(initial);
  const [filters, setFilters] = useState<Filters>(initial);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AttendancePage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "workDate", sortDirection: "desc" });
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    fetch(`/api/v1/admin/attendance?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to load attendance (${response.status})`); return result.data as AttendancePage; })
      .then((result) => { setData(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load attendance"); });
    return () => controller.abort();
  }, [filters, page]);

  function apply(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setPage(0); setFilters(draft); }
  function update(key: keyof Filters, value: string) { setDraft((current) => ({ ...current, [key]: value })); }

  return <PageContainer><p className="text-xs font-bold uppercase tracking-widest text-primary">Workforce</p><h1 className="mb-5 text-3xl font-bold">Attendance</h1>
    <form onSubmit={apply} className="mb-5 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-5">
      <label className="text-sm">Employee code<input className="mt-1 w-full rounded-lg border px-3 py-2" value={draft.employeeCode} onChange={(event) => update("employeeCode", event.target.value)} /></label>
      <label className="text-sm">Status<select className="mt-1 w-full rounded-lg border px-3 py-2" value={draft.status} onChange={(event) => update("status", event.target.value)}><option value="">All</option>{["PRESENT", "PARTIAL", "INCOMPLETE", "ABSENT", "HOLIDAY", "ON_LEAVE", "HALF_DAY"].map((status) => <option key={status}>{status}</option>)}</select></label>
      <label className="text-sm">From<input type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={draft.fromDate} onChange={(event) => update("fromDate", event.target.value)} /></label>
      <label className="text-sm">To<input type="date" className="mt-1 w-full rounded-lg border px-3 py-2" value={draft.toDate} onChange={(event) => update("toDate", event.target.value)} /></label>
      <button className="self-end rounded-lg bg-primary px-4 py-2 text-primary-foreground" type="submit">Apply filters</button>
    </form>
    {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
    {!data && !error && <p role="status">Loading attendance…</p>}
    {data && <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr><th className="p-3">Date</th><th className="p-3">Employee</th><th className="p-3">Status</th><th className="p-3">Worked</th><th className="p-3">Late</th><th className="p-3">Overtime</th></tr></thead><tbody className="divide-y">{data.content.map((record) => <tr key={record.id}><td className="p-3"><Link className="text-primary hover:underline" href={`/admin/attendance/${record.id}`}>{record.workDate}</Link></td><td className="p-3">{record.employeeNameSnapshot} · {record.employeeCodeSnapshot}</td><td className="p-3">{record.attendanceStatus}</td><td className="p-3">{Math.round(record.totalWorkedMinutes / 60 * 10) / 10} h</td><td className="p-3">{record.lateByMinutes} min</td><td className="p-3">{record.overtimeMinutes} min</td></tr>)}</tbody></table>{!data.content.length && <p className="p-5 text-muted-foreground">No attendance records match these filters.</p>}</div>}
    {data && <div className="mt-4 flex items-center justify-end gap-3"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page + 1} of {Math.max(1, data.totalPages)}</span><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>}
  </PageContainer>;
}
