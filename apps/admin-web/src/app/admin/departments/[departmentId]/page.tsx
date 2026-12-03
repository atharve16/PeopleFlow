"use client";

import { use, useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Department = { id: string; departmentCode: string; name: string; description?: string | null; managerEmployeeId?: string | null; status: string };

export default function DepartmentDetailPage({ params }: { params: Promise<{ departmentId: string }> }) {
  const { departmentId } = use(params);
  const [department, setDepartment] = useState<Department | null>(null);
  const [form, setForm] = useState({ departmentCode: "", name: "", description: "", managerEmployeeId: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/v1/admin/departments/${encodeURIComponent(departmentId)}`, { credentials: "same-origin", cache: "no-store", signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.message || `Unable to load department (${response.status})`);
    const next = result.data as Department;
    setDepartment(next); setForm({ departmentCode: next.departmentCode, name: next.name, description: next.description || "", managerEmployeeId: next.managerEmployeeId || "" }); setError(null);
  }, [departmentId]);
  useEffect(() => { const controller = new AbortController(); async function refresh() { try { await load(controller.signal); } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load department"); } } void refresh(); return () => controller.abort(); }, [load]);

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const response = await fetch(`/api/v1/admin/departments/${encodeURIComponent(departmentId)}`, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ departmentCode: form.departmentCode.trim(), name: form.name.trim(), description: form.description.trim(), managerEmployeeId: form.managerEmployeeId.trim() || null }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to update department (${response.status})`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update department"); }
    finally { setBusy(false); }
  }
  async function changeStatus() {
    if (!department) return;
    setBusy(true); setError(null);
    const action = department.status === "ACTIVE" ? "deactivate" : "reactivate";
    try { const response = await fetch(`/api/v1/admin/departments/${encodeURIComponent(departmentId)}/${action}`, { method: "PATCH", credentials: "same-origin" }); const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to ${action} department (${response.status})`); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update department status"); }
    finally { setBusy(false); }
  }

  return <PageContainer><Link href="/admin/departments" className="text-sm text-primary">← Departments</Link>
    {error && <p role="alert" className="my-4 text-destructive">{error}</p>}
    {!department && !error && <p role="status" className="mt-5">Loading department…</p>}
    {department && <><div className="my-5 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-3xl font-bold">{department.name}</h1><p className="text-sm text-muted-foreground">{department.status}</p></div><button disabled={busy} onClick={changeStatus} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{department.status === "ACTIVE" ? "Deactivate" : "Reactivate"}</button></div>
      <form onSubmit={update} className="grid max-w-3xl gap-5 rounded-xl border bg-card p-6 sm:grid-cols-2"><label className="text-sm">Code<input required pattern="[A-Za-z0-9_-]{2,20}" maxLength={20} className="mt-1 w-full rounded-lg border px-3 py-2" value={form.departmentCode} onChange={(event) => setForm((current) => ({ ...current, departmentCode: event.target.value }))} /></label><label className="text-sm">Name<input required maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2" value={form.name} onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))} /></label><label className="text-sm sm:col-span-2">Description<textarea maxLength={1000} className="mt-1 w-full rounded-lg border p-3" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} /></label><label className="text-sm">Manager employee ID<input className="mt-1 w-full rounded-lg border px-3 py-2" value={form.managerEmployeeId} onChange={(event) => setForm((current) => ({ ...current, managerEmployeeId: event.target.value }))} /></label><div className="sm:col-span-2"><button disabled={busy} type="submit" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">Save changes</button></div></form>
    </>}
  </PageContainer>;
}
