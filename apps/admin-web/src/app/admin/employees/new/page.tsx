"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Employee = { id: string };
type Form = { firstName: string; lastName: string; email: string; phone: string; designation: string; employmentType: string; joiningDate: string };
const initial: Form = { firstName: "", lastName: "", email: "", phone: "", designation: "", employmentType: "FULL_TIME", joiningDate: "" };

export default function NewEmployeePage() {
  const router = useRouter();
  const [form, setForm] = useState<Form>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const body = Object.fromEntries(Object.entries(form).filter(([, value]) => value.trim() !== ""));
      const response = await fetch("/api/v1/admin/employees", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to create employee (${response.status})`);
      router.push(`/admin/employees/${(result.data as Employee).id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to create employee"); }
    finally { setBusy(false); }
  }

  function field(name: keyof Form, label: string, type = "text", required = false) {
    return <label className="block text-sm font-medium">{label}<input className="mt-1 w-full rounded-lg border bg-card px-3 py-2" type={type} required={required} value={form[name]} onChange={(event) => setForm((current) => ({ ...current, [name]: event.target.value }))} /></label>;
  }

  return <PageContainer><Link href="/admin/employees" className="text-sm text-primary">← Employees</Link><h1 className="my-5 text-3xl font-bold">Add employee</h1>
    <form onSubmit={submit} className="grid max-w-3xl gap-5 rounded-xl border bg-card p-6 sm:grid-cols-2">
      {field("firstName", "First name", "text", true)}{field("lastName", "Last name", "text", true)}{field("email", "Email", "email", true)}{field("phone", "Phone")}{field("designation", "Designation")}{field("joiningDate", "Joining date", "date", true)}
      <label className="block text-sm font-medium">Employment type<select className="mt-1 w-full rounded-lg border bg-card px-3 py-2" value={form.employmentType} onChange={(event) => setForm((current) => ({ ...current, employmentType: event.target.value }))}><option value="FULL_TIME">Full time</option><option value="PART_TIME">Part time</option><option value="CONTRACT">Contract</option><option value="INTERN">Intern</option></select></label>
      {error && <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p>}
      <div className="flex gap-3 sm:col-span-2"><button type="submit" disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : "Create employee"}</button><Link href="/admin/employees" className="rounded-lg border px-4 py-2">Cancel</Link></div>
    </form>
  </PageContainer>;
}
