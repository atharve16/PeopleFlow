"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Page<T> = { content: T[]; totalElements?: number };
type Employee = { id: string; firstName: string; lastName: string; employeeCode: string };
type Leave = { id: string; employeeCode: string; leaveType: string; startDate: string; endDate: string };
type Holiday = { id: string; name: string; date: string };
type Summary = { presentCount: number; incompleteCount: number };
type Dashboard = { employees: Page<Employee>; leaves: Page<Leave>; holidays: Page<Holiday>; summary: Summary };
type Section = keyof Dashboard;

async function load<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`/api/v1/${path}`, { credentials: "same-origin", cache: "no-store", signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(body?.message || `Unable to load dashboard data (${response.status})`);
  }
  return (await response.json()).data as T;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<Partial<Dashboard>>({});
  const [errors, setErrors] = useState<Partial<Record<Section, string>>>({});
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    function section<K extends Section>(key: K, path: string) {
      void load<Dashboard[K]>(path, controller.signal)
        .then((value) => { if (!controller.signal.aborted) { setData((current) => ({ ...current, [key]: value })); setErrors((current) => ({ ...current, [key]: undefined })); } })
        .catch((cause: unknown) => { if (!controller.signal.aborted) setErrors((current) => ({ ...current, [key]: cause instanceof Error ? cause.message : "Unable to load dashboard data" })); });
    }
    section("employees", "admin/employees?employmentStatus=ACTIVE&page=0&limit=5&sortBy=createdAt&sortDirection=desc");
    section("leaves", "admin/leaves?status=PENDING&page=0&limit=5&sortBy=createdAt&sortDirection=desc");
    section("holidays", `admin/holidays?active=true&fromDate=${today}&page=0&limit=5&sortDirection=asc`);
    section("summary", `admin/attendance/summary?fromDate=${today}&toDate=${today}`);
    return () => controller.abort();
  }, [revision]);

  const cards: [string, number | undefined, string][] = [
    ["Active employees", data.employees?.totalElements, "/admin/employees"],
    ["Present today", data.summary?.presentCount, "/admin/attendance"],
    ["Pending leaves", data.leaves?.totalElements, "/admin/leaves"],
    ["Incomplete today", data.summary?.incompleteCount, "/admin/attendance"],
  ];
  const state = (key: Section) => errors[key]
    ? <p role="alert" className="text-sm text-destructive">{errors[key]}</p>
    : <p role="status" className="text-sm text-muted-foreground">Loadingâ€¦</p>;

  return <PageContainer>
    <div className="mb-6 flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Admin workspace</p><h1 className="text-3xl font-bold">Workforce overview</h1></div><button className="rounded-lg border px-4 py-2 text-sm" onClick={() => setRevision((value) => value + 1)}>Refresh</button></div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value, href]) => <Link key={label} href={href} className="rounded-xl border bg-card p-5 shadow-sm"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-semibold">{value ?? (errors[label === "Active employees" ? "employees" : label === "Pending leaves" ? "leaves" : "summary"] ? "Unavailable" : "â€¦")}</p></Link>)}</div>
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <section className="rounded-xl border bg-card p-5"><h2 className="mb-4 text-lg font-semibold">Pending leave requests</h2>{data.leaves ? data.leaves.content.length ? <ul className="divide-y">{data.leaves.content.map((leave) => <li key={leave.id} className="py-3"><Link href={`/admin/leaves/${leave.id}`} className="text-primary hover:underline">{leave.employeeCode} Â· {leave.leaveType}</Link><p className="text-sm text-muted-foreground">{leave.startDate} to {leave.endDate}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No pending requests.</p> : state("leaves")}</section>
      <section className="rounded-xl border bg-card p-5"><h2 className="mb-4 text-lg font-semibold">Recently added employees</h2>{data.employees ? data.employees.content.length ? <ul className="divide-y">{data.employees.content.map((employee) => <li key={employee.id} className="py-3"><Link href={`/admin/employees/${employee.id}`} className="text-primary hover:underline">{employee.firstName} {employee.lastName}</Link><p className="text-sm text-muted-foreground">{employee.employeeCode}</p></li>)}</ul> : <p className="text-sm text-muted-foreground">No active employees.</p> : state("employees")}</section>
      <section className="rounded-xl border bg-card p-5"><h2 className="mb-4 text-lg font-semibold">Upcoming holidays</h2>{data.holidays ? data.holidays.content.length ? <ul className="divide-y">{data.holidays.content.map((holiday) => <li key={holiday.id} className="flex justify-between gap-2 py-3"><span>{holiday.name}</span><time className="text-sm text-muted-foreground">{holiday.date}</time></li>)}</ul> : <p className="text-sm text-muted-foreground">No upcoming holidays.</p> : state("holidays")}</section>
    </div>
  </PageContainer>;
}
