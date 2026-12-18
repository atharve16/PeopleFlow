"use client";

import { useEffect, useState } from "react";
import { PageContainer } from "@/components/layouts/page-container";

type DayStatus = "PRESENT" | "HALF_DAY" | "ABSENT" | "LEAVE" | "HOLIDAY" | "WEEKLY_OFF" | "IN_PROGRESS" | "UPCOMING" | "UNASSIGNED" | "NOT_EMPLOYED";
type Day = { status: DayStatus; workedMinutes: number; overtimeMinutes: number; lateByMinutes: number; scheduledMinutes: number };
type Employee = { employeeId: string; employeeCode: string; employeeName: string; departmentId: string | null; days: Record<string, Day>; presentDays: number; halfDays: number; absentDays: number; totalWorkedMinutes: number };
type Report = { month: string; dates: string[]; employees: Employee[]; summary: { employeeCount: number; presentDays: number; halfDays: number; absentDays: number; totalWorkedMinutes: number } };
type Department = { id: string; name: string };
type Kind = "hours" | "status";

const presentation: Record<DayStatus, { label: string; title: string; style: string }> = {
  PRESENT: { label: "P", title: "Present", style: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" },
  HALF_DAY: { label: "H", title: "Half day", style: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" },
  ABSENT: { label: "A", title: "Absent", style: "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300" },
  LEAVE: { label: "L", title: "Approved leave", style: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300" },
  HOLIDAY: { label: "HD", title: "Holiday", style: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" },
  WEEKLY_OFF: { label: "WO", title: "Weekly off", style: "bg-muted text-muted-foreground" },
  IN_PROGRESS: { label: "…", title: "In progress", style: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300" },
  UPCOMING: { label: "—", title: "Upcoming shift", style: "bg-muted text-muted-foreground" },
  UNASSIGNED: { label: "—", title: "No work assignment", style: "bg-muted text-muted-foreground" },
  NOT_EMPLOYED: { label: "—", title: "Outside employment dates", style: "bg-muted text-muted-foreground" },
};

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function minutes(value: number) {
  const safe = Math.max(0, Math.floor(value || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function dayHeader(value: string) {
  const date = new Date(`${value}T00:00:00`);
  return { number: value.slice(-2), weekday: new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(date) };
}

function DayCell({ day, kind }: { day: Day | undefined; kind: Kind }) {
  if (!day) return <span className="text-muted-foreground">—</span>;
  const item = presentation[day.status];
  if (kind === "status") return <span aria-label={item.title} title={item.title} className={`inline-flex h-7 min-w-8 items-center justify-center rounded-md px-1 text-xs font-bold ${item.style}`}>{item.label}</span>;
  if (["LEAVE", "HOLIDAY", "WEEKLY_OFF", "UPCOMING", "UNASSIGNED", "NOT_EMPLOYED"].includes(day.status)) return <span title={item.title} className="text-xs text-muted-foreground">{item.label}</span>;
  if (day.status === "IN_PROGRESS") return <span className="block whitespace-nowrap text-xs font-medium text-blue-600 dark:text-blue-400">{day.workedMinutes > 0 && <span className="block font-semibold tabular-nums">{minutes(day.workedMinutes)}</span>}In progress</span>;
  return <span className="whitespace-nowrap text-xs font-semibold tabular-nums" title={item.title}>{minutes(day.workedMinutes)}</span>;
}

function Matrix({ report, kind }: { report: Report; kind: Kind }) {
  return <div className="max-w-full overflow-x-auto rounded-xl border border-border bg-card" role="region" aria-label={kind === "hours" ? "Monthly working hours matrix" : "Monthly attendance status matrix"} tabIndex={0}>
    <table className="w-max min-w-full border-collapse text-sm">
      <thead><tr className="border-b border-border bg-muted">
        <th scope="col" className="sticky left-0 z-20 min-w-56 border-r border-border bg-muted px-4 py-3 text-left">Employee</th>
        {report.dates.map((date) => { const header = dayHeader(date); return <th scope="col" key={date} className="min-w-[4.25rem] px-2 py-2 text-center" title={date}><span className="block text-xs font-bold">{header.number}</span><span className="block text-[0.625rem] font-medium text-muted-foreground">{header.weekday}</span></th>; })}
        <th scope="col" className="sticky right-0 z-20 min-w-36 border-l border-border bg-muted px-4 py-3 text-right">Monthly total</th>
      </tr></thead>
      <tbody className="divide-y divide-border">
        {report.employees.map((employee) => <tr key={employee.employeeId} className="hover:bg-muted/30">
          <th scope="row" className="sticky left-0 z-10 min-w-56 border-r border-border bg-card px-4 py-2 text-left"><span className="block max-w-48 truncate font-semibold" title={employee.employeeName}>{employee.employeeName}</span><span className="block font-mono text-xs text-muted-foreground">{employee.employeeCode}</span></th>
          {report.dates.map((date) => <td key={date} className="px-2 py-2 text-center"><DayCell day={employee.days[date]} kind={kind} /></td>)}
          <td className="sticky right-0 z-10 min-w-36 border-l border-border bg-card px-4 py-2 text-right font-semibold tabular-nums">{kind === "hours" ? minutes(employee.totalWorkedMinutes) : <span className="whitespace-nowrap text-xs"><span className="text-emerald-700 dark:text-emerald-400">P {employee.presentDays}</span><span className="mx-1 text-muted-foreground">·</span><span className="text-amber-700 dark:text-amber-400">H {employee.halfDays}</span><span className="mx-1 text-muted-foreground">·</span><span className="text-rose-700 dark:text-rose-400">A {employee.absentDays}</span></span>}</td>
        </tr>)}
        {report.employees.length === 0 && <tr><td colSpan={report.dates.length + 2} className="p-10 text-center text-muted-foreground">No employees match these filters.</td></tr>}
      </tbody>
    </table>
  </div>;
}

export function MonthlyReport({ kind }: { kind: Kind }) {
  const [month, setMonth] = useState(currentMonth);
  const [departmentId, setDepartmentId] = useState("");
  const [employeeCode, setEmployeeCode] = useState("");
  const [departments, setDepartments] = useState<Department[]>([]);
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function loadDepartments() {
      try {
        const result: Department[] = [];
        let page = 0;
        let totalPages = 1;
        while (page < totalPages) {
          const response = await fetch(`/api/v1/admin/departments?page=${page}&limit=100`, { credentials: "same-origin", signal: controller.signal });
          const body = await response.json();
          if (!response.ok) throw new Error(body?.message || "Unable to load departments");
          result.push(...(body.data.content as Department[]));
          totalPages = body.data.totalPages;
          page++;
        }
        setDepartments(result);
      } catch (cause) { if (!controller.signal.aborted) setDepartmentError(cause instanceof Error ? cause.message : "Unable to load departments"); }
    }
    void loadDepartments();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLoading(true);
      setReport(null);
      setError(null);
      const params = new URLSearchParams({ month });
      if (departmentId) params.set("departmentId", departmentId);
      if (employeeCode.trim()) params.set("employeeCode", employeeCode.trim());
      try {
        const response = await fetch(`/api/v1/admin/attendance/reports/monthly?${params}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body?.message || `Unable to load report (${response.status})`);
        if (!body?.data || !Array.isArray(body.data.dates) || !Array.isArray(body.data.employees)) throw new Error("Invalid monthly report response");
        setReport(body.data as Report);
      } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load report"); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }, employeeCode ? 300 : 0);
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [month, departmentId, employeeCode, revision]);

  const isHours = kind === "hours";
  const summary = report?.summary;
  const metrics = summary ? isHours ? [
    ["Total hours worked", minutes(summary.totalWorkedMinutes)],
    ["Employees", String(summary.employeeCount)],
    ["Average per employee", minutes(summary.employeeCount ? Math.round(summary.totalWorkedMinutes / summary.employeeCount) : 0)],
  ] : [
    ["Employees", String(summary.employeeCount)],
    ["Present days", String(summary.presentDays)],
    ["Half-days", String(summary.halfDays)],
    ["Absent days", String(summary.absentDays)],
  ] : [];

  return <PageContainer>
    <p className="text-xs font-bold uppercase tracking-widest text-primary">Attendance reporting</p>
    <h1 className="mt-1 text-3xl font-bold">{isHours ? "Working hours report" : "Monthly attendance report"}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{isHours ? "Daily worked time and monthly totals for each employee." : "Daily attendance status and monthly counts for each employee."}</p>
    <div className="mt-6 grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3">
      <label className="text-sm font-medium">Report month<input type="month" required value={month} onChange={(event) => { if (event.target.value) setMonth(event.target.value); }} className="mt-1.5 block h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
      <label className="text-sm font-medium">Department<select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="mt-1.5 block h-10 w-full rounded-lg border border-border bg-background px-3"><option value="">All departments</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select>{departmentError && <span className="mt-1 block text-xs text-destructive">{departmentError}</span>}</label>
      <label className="text-sm font-medium">Employee code<input type="search" value={employeeCode} onChange={(event) => setEmployeeCode(event.target.value)} placeholder="Search employee code" className="mt-1.5 block h-10 w-full rounded-lg border border-border bg-background px-3" /></label>
    </div>
    {summary && <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(([label, value]) => <div key={label} className="rounded-xl border border-border bg-card p-4"><p className="text-xs font-medium text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{value}</p></div>)}</div>}
    <section className="mt-6" aria-label={isHours ? "Working hours" : "Attendance status"}>
      {loading && <p role="status" className="rounded-xl border border-border bg-card p-10 text-center text-muted-foreground">Loading monthly report…</p>}
      {error && <div role="alert" className="rounded-xl border border-border bg-card p-10 text-center"><p className="font-semibold">Could not load this report</p><p className="mt-1 text-sm text-destructive">{error}</p><button type="button" onClick={() => setRevision((value) => value + 1)} className="mt-4 rounded-lg border border-border px-4 py-2 text-sm">Try again</button></div>}
      {!loading && report && <Matrix report={report} kind={kind} />}
    </section>
    {!isHours && report && <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-xs"><span className="font-semibold">Legend</span>{(["PRESENT", "HALF_DAY", "ABSENT", "LEAVE", "HOLIDAY", "WEEKLY_OFF", "IN_PROGRESS", "UPCOMING"] as DayStatus[]).map((status) => { const item = presentation[status]; return <span key={status} className="inline-flex items-center gap-1"><span className={`rounded px-1.5 py-0.5 font-bold ${item.style}`}>{item.label}</span>{item.title}</span>; })}<span className="text-muted-foreground">— also means unassigned or outside employment dates.</span></div>}
  </PageContainer>;
}
