"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageContainer } from "@/components/layouts/page-container";
import { ShiftForm, type Shift } from "@/components/shifts/shift-form";

type ShiftPage = { content: Shift[]; totalElements: number; totalPages: number };

export default function ShiftsPage() {
  const [data, setData] = useState<ShiftPage | null>(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "createdAt", sortDirection: "desc" });
    fetch(`/api/v1/admin/shifts?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to load shifts (${response.status})`); return result.data as ShiftPage; })
      .then((result) => { setData(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load shifts"); });
    return () => controller.abort();
  }, [page, revision]);
  return <PageContainer><p className="text-xs font-bold uppercase tracking-widest text-primary">Workforce</p><h1 className="mb-5 text-3xl font-bold">Shifts</h1>
    <section className="mb-6"><h2 className="mb-3 text-lg font-semibold">Create shift</h2><ShiftForm onSaved={() => setRevision((value) => value + 1)} /></section>
    {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
    {!data && !error && <p role="status">Loading shifts…</p>}
    {data && <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr><th className="p-3">Code</th><th className="p-3">Name</th><th className="p-3">Hours</th><th className="p-3">Days</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y">{data.content.map((shift) => <tr key={shift.id}><td className="p-3"><Link href={`/admin/shifts/${shift.id}`} className="font-medium text-primary hover:underline">{shift.shiftCode}</Link></td><td className="p-3">{shift.name}</td><td className="p-3">{shift.startTime}–{shift.endTime}</td><td className="p-3">{shift.workingDays.map((day) => day.slice(0, 3)).join(", ")}</td><td className="p-3">{shift.status}</td></tr>)}</tbody></table>{!data.content.length && <p className="p-5 text-muted-foreground">No shifts found.</p>}</div>}
    {data && <div className="mt-4 flex items-center justify-end gap-3"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page + 1} of {Math.max(1, data.totalPages)}</span><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>}
  </PageContainer>;
}
