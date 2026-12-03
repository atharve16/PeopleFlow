"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";
import { ShiftForm, type Shift } from "@/components/shifts/shift-form";

export default function ShiftDetailPage({ params }: { params: Promise<{ shiftId: string }> }) {
  const { shiftId } = use(params);
  const [shift, setShift] = useState<Shift | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/v1/admin/shifts/${encodeURIComponent(shiftId)}`, { credentials: "same-origin", cache: "no-store", signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.message || `Unable to load shift (${response.status})`);
    setShift(result.data as Shift); setError(null);
  }, [shiftId]);
  useEffect(() => { const controller = new AbortController(); async function refresh() { try { await load(controller.signal); } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load shift"); } } void refresh(); return () => controller.abort(); }, [load]);
  async function changeStatus() {
    if (!shift) return;
    setBusy(true); setError(null);
    const action = shift.status === "ACTIVE" ? "deactivate" : "reactivate";
    try { const response = await fetch(`/api/v1/admin/shifts/${encodeURIComponent(shiftId)}/${action}`, { method: "PATCH", credentials: "same-origin" }); const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to ${action} shift (${response.status})`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update shift status"); }
    finally { setBusy(false); }
  }
  return <PageContainer><Link href="/admin/shifts" className="text-sm text-primary">← Shifts</Link>
    {error && <p role="alert" className="my-4 text-destructive">{error}</p>}
    {!shift && !error && <p role="status" className="mt-5">Loading shift…</p>}
    {shift && <><div className="my-5 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-bold">{shift.name}</h1><p className="text-sm text-muted-foreground">{shift.shiftCode} · {shift.status}</p></div><button disabled={busy} onClick={changeStatus} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{shift.status === "ACTIVE" ? "Deactivate" : "Reactivate"}</button></div><ShiftForm key={shift.updatedAt || shift.id} initial={shift} onSaved={setShift} /></>}
  </PageContainer>;
}
