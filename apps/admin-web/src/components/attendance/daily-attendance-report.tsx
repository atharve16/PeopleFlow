"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Download, RefreshCw } from "lucide-react";

import { PageContainer } from "@/components/layouts/page-container";

type AttendanceRecord = {
  id: string;
  employeeId: string;
  employeeCodeSnapshot: string;
  employeeNameSnapshot: string;
  workDate: string;
  attendanceStatus: "PRESENT" | "PARTIAL" | "INCOMPLETE" | "ABSENT" | "HOLIDAY" | "ON_LEAVE" | "HALF_DAY";
  totalWorkedMinutes: number;
  totalBreakMinutes: number;
  lateByMinutes: number;
  earlyDepartureByMinutes: number;
  overtimeMinutes: number;
  sessions: { checkInAt?: string | null; checkOutAt?: string | null; status?: string }[];
};
type AttendancePageData = {
  content: AttendanceRecord[];
  page: number;
  limit: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
};
type ReportKind = "hours" | "status";
type Props = { kind: ReportKind };

const statusStyles: Record<AttendanceRecord["attendanceStatus"], string> = {
  PRESENT: "bg-emerald-50 text-emerald-700",
  PARTIAL: "bg-amber-50 text-amber-700",
  INCOMPLETE: "bg-orange-50 text-orange-700",
  ABSENT: "bg-rose-50 text-rose-700",
  HOLIDAY: "bg-sky-50 text-sky-700",
  ON_LEAVE: "bg-violet-50 text-violet-700",
  HALF_DAY: "bg-amber-50 text-amber-700",
};

function localDateValue() {
  const now = new Date();
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
}

function minutes(value: number) {
  const safe = Math.max(0, Math.floor(value || 0));
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

function time(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit" }).format(date);
}

function csvCell(value: string | number) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

export function DailyAttendanceReport({ kind }: Props) {
  const isHours = kind === "hours";
  const [date, setDate] = useState(localDateValue);
  const [employeeCode, setEmployeeCode] = useState("");
  const [status, setStatus] = useState("");
  const [applied, setApplied] = useState({ date: localDateValue(), employeeCode: "", status: "" });
  const [page, setPage] = useState(0);
  const [data, setData] = useState<AttendancePageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({
      fromDate: applied.date,
      toDate: applied.date,
      page: String(page),
      limit: "100",
      sortBy: "employeeCode",
      sortDirection: "asc",
    });
    if (applied.employeeCode) params.set("employeeCode", applied.employeeCode);
    if (applied.status) params.set("status", applied.status);
    setLoading(true);
    fetch(`/api/v1/admin/attendance?${params.toString()}`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result?.message || `Unable to load report (${response.status})`);
        return result.data as AttendancePageData;
      })
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load report");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [applied, page]);

  const rows = data?.content ?? [];
  const summary = useMemo(() => ({
    employees: rows.length,
    totalMinutes: rows.reduce((sum, row) => sum + row.totalWorkedMinutes, 0),
    present: rows.filter((row) => row.attendanceStatus === "PRESENT").length,
    partial: rows.filter((row) => row.attendanceStatus === "PARTIAL" || row.attendanceStatus === "HALF_DAY").length,
    absent: rows.filter((row) => row.attendanceStatus === "ABSENT").length,
    leave: rows.filter((row) => row.attendanceStatus === "ON_LEAVE").length,
    incomplete: rows.filter((row) => row.attendanceStatus === "INCOMPLETE").length,
    late: rows.filter((row) => row.lateByMinutes > 0).length,
  }), [rows]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(0);
    setApplied({ date, employeeCode: employeeCode.trim(), status });
  }

  function exportCsv() {
    if (!data || rows.length === 0) return;
    const headers = isHours
      ? ["Employee code", "Employee name", "Date", "Status", "Worked (HH:MM)", "Break (HH:MM)", "Late (minutes)", "Early departure (minutes)", "Overtime (HH:MM)", "Sessions"]
      : ["Employee code", "Employee name", "Date", "Attendance status", "Worked (HH:MM)", "Late (minutes)", "Overtime (HH:MM)"];
    const lines = rows.map((row) => isHours
      ? [row.employeeCodeSnapshot, row.employeeNameSnapshot, row.workDate, row.attendanceStatus, minutes(row.totalWorkedMinutes), minutes(row.totalBreakMinutes), row.lateByMinutes, row.earlyDepartureByMinutes, minutes(row.overtimeMinutes), row.sessions?.length ?? 0]
      : [row.employeeCodeSnapshot, row.employeeNameSnapshot, row.workDate, row.attendanceStatus, minutes(row.totalWorkedMinutes), row.lateByMinutes, minutes(row.overtimeMinutes)]);
    const csv = [headers, ...lines].map((line) => line.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${isHours ? "daily-hours" : "daily-attendance-status"}-${applied.date}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const title = isHours ? "Daily hours report" : "Daily attendance status report";
  const description = isHours
    ? "Review employee working time, breaks, late arrivals and overtime for a selected day."
    : "Review the recorded attendance status for each employee on a selected day.";

  return (
    <PageContainer>
      <div className="mb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">Attendance reporting</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-3xl text-sm text-muted-foreground">{description}</p>
      </div>

      <form onSubmit={applyFilters} className="mb-6 grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_auto] xl:items-end">
        <label className="text-sm font-medium">
          Report date
          <input aria-label="Report date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" required />
        </label>
        <label className="text-sm font-medium">
          Employee code
          <input aria-label="Employee code" value={employeeCode} onChange={(event) => setEmployeeCode(event.target.value)} placeholder="Search employee code" className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal" />
        </label>
        <label className="text-sm font-medium">
          Attendance status
          <select aria-label="Attendance status" value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-input bg-background px-3 font-normal">
            <option value="">All statuses</option>
            {["PRESENT", "PARTIAL", "INCOMPLETE", "ABSENT", "HALF_DAY", "ON_LEAVE", "HOLIDAY"].map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <button type="submit" className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90">Apply filters</button>
      </form>

      {data && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(isHours ? [
            { label: "Total hours worked", value: minutes(summary.totalMinutes), note: "Current page total" },
            { label: "Employees", value: String(data.totalElements), note: "Matching attendance records" },
            { label: "Average working time", value: minutes(rows.length ? Math.round(summary.totalMinutes / rows.length) : 0), note: "Per employee on this page" },
            { label: "Late arrivals", value: String(summary.late), note: "Employees with late minutes" },
          ] : [
            { label: "Present", value: String(summary.present), note: "Recorded as present" },
            { label: "Partial / half day", value: String(summary.partial), note: "Recorded partial attendance" },
            { label: "Absent", value: String(summary.absent), note: "Recorded as absent" },
            { label: "On leave", value: String(summary.leave), note: "Recorded as on leave" },
          ]).map((metric) => (
            <section key={metric.label} className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-muted-foreground">{metric.label}</p>
              <p className="mt-2 text-2xl font-bold tabular-nums">{metric.value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{metric.note}</p>
            </section>
          ))}
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 className="font-semibold">{isHours ? "Employee working hours" : "Employee attendance status"}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{applied.date} · {data?.totalElements ?? 0} matching records</p>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setApplied({ date, employeeCode: employeeCode.trim(), status })} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted" disabled={loading}>
              <RefreshCw className="size-4" /> Refresh
            </button>
            <button type="button" onClick={exportCsv} disabled={!rows.length} className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-muted disabled:opacity-50">
              <Download className="size-4" /> Export CSV
            </button>
          </div>
        </div>

        {error && <p role="alert" className="border-b border-border px-4 py-3 text-sm text-destructive">{error}</p>}
        {loading && !data ? <div role="status" className="p-10 text-center text-sm text-muted-foreground">Loading report…</div> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="sticky left-0 z-10 bg-muted/95 px-4 py-3">Employee</th>
                  {isHours ? <><th className="px-4 py-3">Status</th><th className="px-4 py-3">Worked</th><th className="px-4 py-3">Break</th><th className="px-4 py-3">Late</th><th className="px-4 py-3">Overtime</th><th className="px-4 py-3">Sessions</th></> : <><th className="px-4 py-3">Attendance status</th><th className="px-4 py-3">Worked</th><th className="px-4 py-3">Late by</th><th className="px-4 py-3">Overtime</th></>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30">
                    <td className="sticky left-0 z-[1] bg-card px-4 py-3">
                      <span className="block font-semibold">{row.employeeNameSnapshot}</span>
                      <span className="mt-0.5 block font-mono text-xs text-muted-foreground">{row.employeeCodeSnapshot}</span>
                    </td>
                    {isHours ? <>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[row.attendanceStatus]}`}>{row.attendanceStatus.replaceAll("_", " ")}</span></td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{minutes(row.totalWorkedMinutes)}</td>
                      <td className="px-4 py-3 tabular-nums">{minutes(row.totalBreakMinutes)}</td>
                      <td className="px-4 py-3 tabular-nums">{row.lateByMinutes} min</td>
                      <td className="px-4 py-3 tabular-nums">{minutes(row.overtimeMinutes)}</td>
                      <td className="px-4 py-3 tabular-nums">{row.sessions?.length ?? 0}</td>
                    </> : <>
                      <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[row.attendanceStatus]}`}>{row.attendanceStatus.replaceAll("_", " ")}</span></td>
                      <td className="px-4 py-3 tabular-nums">{minutes(row.totalWorkedMinutes)}</td>
                      <td className="px-4 py-3 tabular-nums">{row.lateByMinutes > 0 ? `${row.lateByMinutes} min` : "—"}</td>
                      <td className="px-4 py-3 tabular-nums">{minutes(row.overtimeMinutes)}</td>
                    </>}
                  </tr>
                ))}
                {!rows.length && !loading && <tr><td colSpan={isHours ? 7 : 5} className="px-4 py-12 text-center text-sm text-muted-foreground">No attendance records found for the selected date and filters.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <p className="text-xs text-muted-foreground">Page {data.page + 1} of {data.totalPages} · {data.totalElements} records</p>
            <div className="flex gap-2">
              <button type="button" disabled={data.first || loading} onClick={() => setPage((value) => Math.max(0, value - 1))} className="rounded-lg border border-border px-3 py-1.5 text-sm disabled:opacity-40">Previous</button>
              <button type="button" disabled={data.last || loading} onClick={() => setPage((value) => value + 1)} className="rounded-lg border border-border px-3 py-1.5 text-sm disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </section>
      {!isHours && <p className="mt-3 text-xs text-muted-foreground">This report lists attendance records returned by the attendance service. Employees without an attendance record are not automatically classified as absent.</p>}
    </PageContainer>
  );
}
