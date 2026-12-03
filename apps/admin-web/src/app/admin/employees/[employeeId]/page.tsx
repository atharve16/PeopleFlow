"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Employee = { id: string; employeeCode: string; firstName: string; lastName: string; email: string; phone?: string; designation?: string; departmentId?: string; employmentType: string; employmentStatus: string; joiningDate: string; workLocation?: string };

export default function EmployeeDetailPage({ params }: { params: Promise<{ employeeId: string }> }) {
  const { employeeId } = use(params);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`/api/v1/admin/employees/${encodeURIComponent(employeeId)}`, { credentials: "same-origin", cache: "no-store", signal });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.message || `Unable to load employee (${response.status})`);
    setEmployee(result.data as Employee); setError(null);
  }, [employeeId]);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try { await load(controller.signal); }
      catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load employee"); }
    }
    void refresh();
    return () => controller.abort();
  }, [load]);

  async function changeStatus() {
    if (!employee) return;
    setBusy(true); setError(null);
    const action = employee.employmentStatus === "ACTIVE" ? "deactivate" : "reactivate";
    try {
      const response = await fetch(`/api/v1/admin/employees/${encodeURIComponent(employeeId)}/${action}`, { method: "PATCH", credentials: "same-origin" });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to ${action} employee (${response.status})`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to update employee"); }
    finally { setBusy(false); }
  }

  return <PageContainer><Link href="/admin/employees" className="text-sm text-primary">← Employees</Link>
    {error && <p role="alert" className="my-4 text-destructive">{error}</p>}
    {!employee && !error && <p role="status" className="mt-5">Loading employee…</p>}
    {employee && <><div className="my-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-muted-foreground">{employee.employeeCode}</p><h1 className="text-3xl font-bold">{employee.firstName} {employee.lastName}</h1></div><button disabled={busy} onClick={changeStatus} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{employee.employmentStatus === "ACTIVE" ? "Deactivate" : "Reactivate"}</button></div>
      <dl className="grid max-w-3xl gap-5 rounded-xl border bg-card p-6 sm:grid-cols-2">{[
        ["Status", employee.employmentStatus], ["Email", employee.email], ["Phone", employee.phone], ["Designation", employee.designation], ["Department ID", employee.departmentId], ["Employment type", employee.employmentType], ["Joining date", employee.joiningDate], ["Work location", employee.workLocation],
      ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value || "—"}</dd></div>)}</dl>
      <div className="mt-5 flex flex-wrap gap-5"><Link href={`/admin/employees/${employeeId}/edit`} className="text-primary hover:underline">Edit employee</Link><Link href={`/admin/employees/${employeeId}/salary`} className="text-primary hover:underline">View and update salary structure</Link></div>
    </>}
  </PageContainer>;
}
