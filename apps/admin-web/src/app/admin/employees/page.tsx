"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageContainer } from "@/components/layouts/page-container";

type Employee = { id: string; employeeCode: string; firstName: string; lastName: string; email: string; employmentStatus: string; departmentName?: string };
type EmployeePage = { content: Employee[]; totalElements: number; totalPages: number };

export default function EmployeesPage() {
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [page, setPage] = useState(0);
  const [data, setData] = useState<EmployeePage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "createdAt", sortDirection: "desc" });
    if (submitted) params.set("search", submitted);
    fetch(`/api/v1/admin/employees?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Unable to load employees (${response.status})`);
        return (await response.json()).data as EmployeePage;
      }).then((result) => { setData(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load employees"); });
    return () => controller.abort();
  }, [page, submitted]);

  return <PageContainer>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Workforce</p><h1 className="text-3xl font-bold">Employees</h1><p className="text-sm text-muted-foreground">{data?.totalElements ?? "—"} employees</p></div><Link href="/admin/employees/new" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">Add employee</Link></div>
    <form className="mb-5 flex gap-2" onSubmit={(event) => { event.preventDefault(); setPage(0); setSubmitted(search.trim()); }}><input aria-label="Search employees" className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2" placeholder="Search name, code or email" value={search} onChange={(event) => setSearch(event.target.value)} /><button className="rounded-lg border px-4 py-2" type="submit">Search</button></form>
    {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
    {!data && !error && <p role="status">Loading employees…</p>}
    {data && <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr><th className="p-3">Employee</th><th className="p-3">Code</th><th className="p-3">Email</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y">{data.content.map((employee) => <tr key={employee.id}><td className="p-3"><Link className="font-medium text-primary hover:underline" href={`/admin/employees/${employee.id}`}>{employee.firstName} {employee.lastName}</Link></td><td className="p-3">{employee.employeeCode}</td><td className="p-3">{employee.email}</td><td className="p-3">{employee.employmentStatus}</td></tr>)}</tbody></table>{!data.content.length && <p className="p-5 text-muted-foreground">No employees found.</p>}</div>}
    {data && <div className="mt-4 flex items-center justify-end gap-3"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page + 1} of {Math.max(1, data.totalPages)}</span><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>}
  </PageContainer>;
}
