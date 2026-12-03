"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layouts/page-container";

type Department = { id: string; departmentCode: string; name: string; description?: string; status: string; managerEmployeeId?: string };
type DepartmentPage = { content: Department[]; totalElements: number; totalPages: number };

export default function DepartmentsPage() {
  const [data, setData] = useState<DepartmentPage | null>(null);
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "20", sortBy: "createdAt", sortDirection: "desc" });
    if (query) params.set("search", query);
    fetch(`/api/v1/admin/departments?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to load departments (${response.status})`); return result.data as DepartmentPage; })
      .then((result) => { setData(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load departments"); });
    return () => controller.abort();
  }, [page, query, revision]);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const response = await fetch("/api/v1/admin/departments", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ departmentCode: code.trim(), name: name.trim(), description: description.trim() }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to create department (${response.status})`);
      setCode(""); setName(""); setDescription(""); reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create department"); }
    finally { setBusy(false); }
  }

  return <PageContainer><p className="text-xs font-bold uppercase tracking-widest text-primary">Workforce</p><h1 className="mb-5 text-3xl font-bold">Departments</h1>
    <form onSubmit={create} className="mb-6 grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"><label className="text-sm">Code<input required pattern="[A-Za-z0-9_-]{2,20}" maxLength={20} className="mt-1 w-full rounded-lg border px-3 py-2" value={code} onChange={(event) => setCode(event.target.value)} /></label><label className="text-sm">Name<input required maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2" value={name} onChange={(event) => setName(event.target.value)} /></label><label className="text-sm">Description<input maxLength={1000} className="mt-1 w-full rounded-lg border px-3 py-2" value={description} onChange={(event) => setDescription(event.target.value)} /></label><button disabled={busy} type="submit" className="self-end rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : "Add department"}</button></form>
    <form className="mb-5 flex gap-2" onSubmit={(event) => { event.preventDefault(); setPage(0); setQuery(search.trim()); }}><input aria-label="Search departments" className="min-w-0 flex-1 rounded-lg border bg-card px-3 py-2" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search departments" /><button type="submit" className="rounded-lg border px-4 py-2">Search</button></form>
    {error && <p role="alert" className="mb-4 text-destructive">{error}</p>}
    {!data && !error && <p role="status">Loading departments…</p>}
    {data && <div className="overflow-x-auto rounded-xl border bg-card"><table className="w-full text-left text-sm"><thead className="border-b bg-muted"><tr><th className="p-3">Code</th><th className="p-3">Name</th><th className="p-3">Description</th><th className="p-3">Status</th></tr></thead><tbody className="divide-y">{data.content.map((department) => <tr key={department.id}><td className="p-3"><Link href={`/admin/departments/${department.id}`} className="font-medium text-primary hover:underline">{department.departmentCode}</Link></td><td className="p-3">{department.name}</td><td className="p-3">{department.description || "—"}</td><td className="p-3">{department.status}</td></tr>)}</tbody></table>{!data.content.length && <p className="p-5 text-muted-foreground">No departments found.</p>}</div>}
    {data && <div className="mt-4 flex items-center justify-end gap-3"><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page === 0} onClick={() => setPage((value) => value - 1)}>Previous</button><span className="text-sm">Page {page + 1} of {Math.max(1, data.totalPages)}</span><button className="rounded border px-3 py-1 disabled:opacity-40" disabled={page + 1 >= data.totalPages} onClick={() => setPage((value) => value + 1)}>Next</button></div>}
  </PageContainer>;
}
