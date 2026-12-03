"use client";

import { useState, type FormEvent } from "react";

export type Shift = { id: string; shiftCode: string; name: string; description?: string | null; startTime: string; endTime: string; workingDays: string[]; gracePeriodMinutes: number; earlyDepartureGraceMinutes: number; expectedBreakMinutes: number; minimumBreakMinutes?: number | null; flexible: boolean; status: string; updatedAt?: string };
const days = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
const empty = { shiftCode: "", name: "", description: "", startTime: "09:00", endTime: "18:00", workingDays: days.slice(0, 5), gracePeriodMinutes: 0, earlyDepartureGraceMinutes: 0, expectedBreakMinutes: 0, minimumBreakMinutes: 0, flexible: false };

export function ShiftForm({ initial, onSaved }: { initial?: Shift; onSaved: (shift: Shift) => void }) {
  const [form, setForm] = useState({ ...empty, ...initial, description: initial?.description || "", minimumBreakMinutes: initial?.minimumBreakMinutes ?? 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) { setForm((current) => ({ ...current, [key]: value })); }
  function toggle(day: string) { update("workingDays", form.workingDays.includes(day) ? form.workingDays.filter((item) => item !== day) : [...form.workingDays, day]); }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(null);
    if (!form.workingDays.length) { setError("Choose at least one working day"); setBusy(false); return; }
    try {
      const path = initial ? `/api/v1/admin/shifts/${encodeURIComponent(initial.id)}` : "/api/v1/admin/shifts";
      const body = { shiftCode: form.shiftCode.trim(), name: form.name.trim(), description: form.description.trim(), startTime: form.startTime, endTime: form.endTime, workingDays: form.workingDays, gracePeriodMinutes: Number(form.gracePeriodMinutes), earlyDepartureGraceMinutes: Number(form.earlyDepartureGraceMinutes), expectedBreakMinutes: Number(form.expectedBreakMinutes), minimumBreakMinutes: Number(form.minimumBreakMinutes), flexible: form.flexible };
      const response = await fetch(path, { method: initial ? "PATCH" : "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.message || `Unable to save shift (${response.status})`);
      onSaved(result.data as Shift);
      if (!initial) setForm({ ...empty });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to save shift"); }
    finally { setBusy(false); }
  }

  return <form onSubmit={save} className="grid gap-4 rounded-xl border bg-card p-5 sm:grid-cols-2 lg:grid-cols-3">
    <label className="text-sm">Code<input required pattern="[A-Za-z0-9_-]{2,20}" maxLength={20} className="mt-1 w-full rounded-lg border px-3 py-2" value={form.shiftCode} onChange={(event) => update("shiftCode", event.target.value)} /></label>
    <label className="text-sm">Name<input required maxLength={120} className="mt-1 w-full rounded-lg border px-3 py-2" value={form.name} onChange={(event) => update("name", event.target.value)} /></label>
    <label className="text-sm">Description<input maxLength={1000} className="mt-1 w-full rounded-lg border px-3 py-2" value={form.description} onChange={(event) => update("description", event.target.value)} /></label>
    <label className="text-sm">Start time<input required type="time" className="mt-1 w-full rounded-lg border px-3 py-2" value={form.startTime} onChange={(event) => update("startTime", event.target.value)} /></label>
    <label className="text-sm">End time<input required type="time" className="mt-1 w-full rounded-lg border px-3 py-2" value={form.endTime} onChange={(event) => update("endTime", event.target.value)} /></label>
    {(["gracePeriodMinutes", "earlyDepartureGraceMinutes", "expectedBreakMinutes", "minimumBreakMinutes"] as const).map((key) => <label key={key} className="text-sm">{key.replace(/([A-Z])/g, " $1")}<input required type="number" min={0} max={1440} className="mt-1 w-full rounded-lg border px-3 py-2" value={form[key]} onChange={(event) => update(key, Number(event.target.value))} /></label>)}
    <fieldset className="sm:col-span-2 lg:col-span-3"><legend className="mb-2 text-sm">Working days</legend><div className="flex flex-wrap gap-3">{days.map((day) => <label key={day} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={form.workingDays.includes(day)} onChange={() => toggle(day)} />{day.slice(0, 3)}</label>)}</div></fieldset>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.flexible} onChange={(event) => update("flexible", event.target.checked)} />Flexible shift</label>
    {error && <p role="alert" className="text-sm text-destructive sm:col-span-2 lg:col-span-3">{error}</p>}
    <div className="sm:col-span-2 lg:col-span-3"><button disabled={busy} type="submit" className="rounded-lg bg-primary px-4 py-2 text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : initial ? "Save shift" : "Create shift"}</button></div>
  </form>;
}
