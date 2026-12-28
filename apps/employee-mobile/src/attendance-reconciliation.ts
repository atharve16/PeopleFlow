import type { PendingPunch, PunchBaseline } from "./api";
import { ApiError } from "./errors";
import type { Attendance, AttendanceStatus } from "./models";

export type PunchOperation = { action: "check-in" | "check-out"; attendance: Attendance };

export function operationMatches(mode: "check-in" | "check-out", operation: PunchOperation | null): boolean {
  return operation?.action === mode;
}

export type ReconciliationOutcome =
  | "EXACT_OPERATION_CONFIRMED"
  | "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED"
  | "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION"
  | "OPERATION_STATE_UNKNOWN"
  | "OPERATION_KEY_ACTION_MISMATCH";

export function requiresPendingVerification(
  mode: PendingPunch["mode"] | null,
  outcome: ReconciliationOutcome | null,
  activeSession: boolean,
): boolean {
  return Boolean(mode && (outcome !== "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED" ||
    (mode === "check-in" ? activeSession : !activeSession)));
}

export function requiresPunchReconciliation(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 409 ||
    error.status >= 500 || error.code === "UNREADABLE_RESPONSE" || error.code === "SESSION_CHANGED");
}

export function punchBaseline(status: AttendanceStatus): PunchBaseline {
  return {
    activeSession: status.activeSession,
    recordId: status.attendance?.id ?? null,
    sessionIds: status.attendance?.sessions.map((session) => session.sessionId) ?? [],
    openSessionId: status.attendance?.sessions.find((session) => session.status === "OPEN")?.sessionId ?? null,
  };
}

export function classifyPunchReconciliation(
  pending: PendingPunch,
  operation: PunchOperation | null,
  status: AttendanceStatus | null,
): ReconciliationOutcome {
  if (operation) return operationMatches(pending.mode, operation)
    ? "EXACT_OPERATION_CONFIRMED" : "OPERATION_KEY_ACTION_MISMATCH";
  if (!status || (status.companyDate && status.companyDate !== pending.workDate))
    return "OPERATION_STATE_UNKNOWN";

  const record = status.attendance?.workDate === pending.workDate ? status.attendance : null;
  const before = pending.baseline;
  if (before?.recordId && record && before.recordId !== record.id)
    return "OPERATION_STATE_UNKNOWN";
  if (pending.mode === "check-in") {
    if (record && before && record.sessions.some((session) => !before.sessionIds.includes(session.sessionId)))
      return "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION";
    if (record && status.activeSession && !before?.activeSession)
      return "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION";
  } else {
    const previousSession = before?.openSessionId
      ? record?.sessions.find((session) => session.sessionId === before.openSessionId) : null;
    if (previousSession && (previousSession.status !== "OPEN" || Boolean(previousSession.checkOutAt)))
      return "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION";
    if (!status.activeSession && record && (!before || before.activeSession) &&
        record.sessions.some((session) => Boolean(session.checkOutAt)))
      return "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION";
  }
  return "OPERATION_NOT_FOUND_AND_STATE_UNCHANGED";
}

export async function resolvePunchReconciliation(
  pending: PendingPunch,
  lookup: (key: string) => Promise<PunchOperation | null>,
  readStatus: () => Promise<AttendanceStatus>,
  readWorkDate?: (date: string) => Promise<Attendance | null>,
): Promise<{ outcome: ReconciliationOutcome; operation: PunchOperation | null;
  status: AttendanceStatus; relevantStatus: AttendanceStatus }> {
  let operation = await lookup(pending.key);
  let status = await readStatus();
  let relevantStatus = status;
  if (!operation && status.companyDate && status.companyDate !== pending.workDate && readWorkDate) {
    const attendance = await readWorkDate(pending.workDate);
    relevantStatus = { ...status, attendance, activeSession: attendance?.activeSession ?? false,
      companyDate: pending.workDate };
  }
  let outcome = classifyPunchReconciliation(pending, operation, relevantStatus);
  if (outcome === "OPERATION_SUPERSEDED_BY_ANOTHER_ACTION") {
    // Confirm the key did not commit between the first lookup and the status read.
    operation = await lookup(pending.key);
    outcome = classifyPunchReconciliation(pending, operation, relevantStatus);
    if (outcome === "EXACT_OPERATION_CONFIRMED") {
      status = await readStatus();
      relevantStatus = status;
    }
  }
  return { outcome, operation, status, relevantStatus };
}

