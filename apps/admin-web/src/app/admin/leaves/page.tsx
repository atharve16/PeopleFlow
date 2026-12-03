"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageContainer } from "@/components/layouts/page-container";

type Leave = { id: string; employeeCode: string; leaveType: string; startDate: string; endDate: string; totalDays: number; status: string };
type LeavePage = { content: Leave[]; totalElements: number; totalPages: number };

export default function LeavesPage() {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<LeavePage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "createdAt", sortDirection: "desc" });
    if (status) params.set("status", status);
    fetch(`/api/v1/admin/leaves?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to load leaves (${response.status})`); return result.data as LeavePage; })
      .then((result) => { setData(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load leaves"); });
    return () => controller.abort();
  }, [page, status]);

  return <PageContainer><p className="text-xs font-bold uppercase tracking-widest text-primary">Time and pay</p><h1 className="mb-5 text-3xl font-bold">Leave requests</h1>
    <label className="mb-5 block max-w-xs text-sm">Status<select value={status} onChange={(event) => { setPage(0); setStatus(event.target.value); }} className="mt-1 w-full rounded-lg border bg-card px-3 py-2"><option value="">All statuses</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="CANCELLED">Cancelled</option></select></label>
    {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
    {!data && !error && <p role="status">Loading leave requests…</p>}
    {data && <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr><th className="p-3">Employee</th><th className="p-3">Type</th><th className="p-3">Dates</th><th className="p-3">Days</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y">{data.content.map((leave) => <tr key={leave.id}><td className="p-3"><Link href={`/admin/leaves/${leave.id}`} className="font-medium text-primary hover:underline">{leave.employeeCode}</Link></td><td className="p-3">{leave.leaveType}</td><td className="p-3">{leave.startDate} to {leave.endDate}</td><td className="p-3">{leave.totalDays}</td><td className="p-3">{leave.status}</td></tr>)}</tbody></table>{!data.content.length && <p className="p-5 text-muted-foreground">No leave requests match this filter.</p>}</div>}
    {data && <div className="mt-4 flex items-center justify-end gap-3"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page + 1} of {Math.max(1, data.totalPages)}</span><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>}
  </PageContainer>;
}
