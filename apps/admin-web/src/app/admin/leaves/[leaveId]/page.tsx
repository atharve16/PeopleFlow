"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Leave = { id: string; employeeCode: string; leaveType: string; startDate: string; endDate: string; totalDays: number; reason: string; status: string; adminRemarks?: string | null; reviewedAt?: string | null };

export default function LeaveDetailPage({ params }: { params: Promise<{ leaveId: string }> }) {
  const { leaveId } = use(params);
  const [leave, setLeave] = useState<Leave | null>(null);
  const [remarks, setRemarks] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/v1/admin/leaves/${encodeURIComponent(leaveId)}`, { credentials: "same-origin", cache: "no-store", signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.message || `Unable to load leave request (${response.status})`);
    setLeave(result.data as Leave); setError(null);
  }, [leaveId]);
  useEffect(() => {
    const controller = new AbortController();
    async function refresh() { try { await load(controller.signal); } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load leave request"); } }
    void refresh(); return () => controller.abort();
  }, [load]);

  async function decide(action: "approve" | "reject") {
    if (action === "reject" && !remarks.trim()) { setError("Rejection remarks are required"); return; }
    setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/v1/admin/leaves/${encodeURIComponent(leaveId)}/${action}`, { method: "PATCH", credentials: "same-origin", ...(action === "reject" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ remarks: remarks.trim() }) } : {}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to ${action} leave (${response.status})`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update leave request"); }
    finally { setBusy(false); }
  }

  return <PageContainer><Link href="/admin/leaves" className="text-sm text-primary">← Leave requests</Link>
    {error && <p role="alert" className="my-4 text-destructive">{error}</p>}
    {!leave && !error && <p role="status" className="mt-5">Loading leave request…</p>}
    {leave && <><h1 className="my-5 text-3xl font-bold">{leave.employeeCode} · {leave.leaveType}</h1><dl className="grid max-w-3xl gap-5 rounded-xl border bg-card p-6 sm:grid-cols-2">{[
      ["Status", leave.status], ["From", leave.startDate], ["To", leave.endDate], ["Days", String(leave.totalDays)], ["Reason", leave.reason], ["Admin remarks", leave.adminRemarks], ["Reviewed at", leave.reviewedAt],
    ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value || "—"}</dd></div>)}</dl>
      {leave.status === "PENDING" && <div className="mt-5 max-w-3xl space-y-3"><button className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50" disabled={busy} onClick={() => decide("approve")}>Approve request</button><label className="block text-sm">Rejection remarks<textarea maxLength={500} className="mt-1 block w-full rounded-lg border bg-card p-3" value={remarks} onChange={(event) => setRemarks(event.target.value)} /></label><button className="rounded-lg border border-destructive px-4 py-2 text-destructive disabled:opacity-50" disabled={busy} onClick={() => decide("reject")}>Reject request</button></div>}
    </>}
  </PageContainer>;
}
