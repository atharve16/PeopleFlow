"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { PageContainer } from "@/components/layouts/page-container";

type Session = { sessionId: string; checkInAt: string; checkOutAt?: string | null; status: string };
type Attendance = { id: string; employeeCodeSnapshot: string; employeeNameSnapshot: string; workDate: string; attendanceStatus: string; totalWorkedMinutes: number; totalBreakMinutes: number; lateByMinutes: number; earlyDepartureByMinutes: number; overtimeMinutes: number; sessions: Session[] };

export default function AttendanceDetailPage({ params }: { params: Promise<{ attendanceId: string }> }) {
  const { attendanceId } = use(params);
  const [record, setRecord] = useState<Attendance | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/v1/admin/attendance/${encodeURIComponent(attendanceId)}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal })
      .then(async (response) => { const result = await response.json(); if (!response.ok) throw new Error(result?.message || `Unable to load attendance (${response.status})`); return result.data as Attendance; })
      .then((result) => { setRecord(result); setError(null); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to load attendance"); });
    return () => controller.abort();
  }, [attendanceId]);

  return <PageContainer><Link href="/admin/attendance" className="text-sm text-primary">← Attendance</Link>
    {error && <p role="alert" className="my-4 text-destructive">{error}</p>}
    {!record && !error && <p role="status" className="mt-5">Loading attendance…</p>}
    {record && <><p className="mt-5 text-sm text-muted-foreground">{record.workDate} · {record.employeeCodeSnapshot}</p><h1 className="mb-5 text-3xl font-bold">{record.employeeNameSnapshot}</h1>
      <dl className="grid max-w-4xl gap-5 rounded-xl border bg-card p-6 sm:grid-cols-3">{[
        ["Status", record.attendanceStatus], ["Worked", `${record.totalWorkedMinutes} min`], ["Breaks", `${record.totalBreakMinutes} min`], ["Late", `${record.lateByMinutes} min`], ["Early departure", `${record.earlyDepartureByMinutes} min`], ["Overtime", `${record.overtimeMinutes} min`],
      ].map(([label, value]) => <div key={label}><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl>
      <section className="mt-6 max-w-4xl rounded-xl border bg-card p-6"><h2 className="mb-3 text-lg font-semibold">Sessions</h2>{record.sessions.length ? <ul className="divide-y">{record.sessions.map((session) => <li key={session.sessionId} className="grid gap-2 py-3 text-sm sm:grid-cols-3"><span>In: {session.checkInAt}</span><span>Out: {session.checkOutAt || "Open"}</span><span>{session.status}</span></li>)}</ul> : <p className="text-sm text-muted-foreground">No sessions recorded.</p>}</section>
    </>}
  </PageContainer>;
}
