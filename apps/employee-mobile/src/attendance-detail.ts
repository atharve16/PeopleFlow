import type { Attendance } from "./models";

// workDate is Java LocalDate. Keep it as a calendar date, without UTC conversion.
export function attendanceDayDetails(record: Attendance) {
  return {
    date: record.workDate,
    status: record.attendanceStatus,
    workedMinutes: record.totalWorkedMinutes,
    activeSession: record.activeSession,
    office: record.officeSnapshot?.name ?? null,
    shift: record.shiftSnapshot?.shiftName ?? null,
    sessions: record.sessions.map((session) => ({
      id: session.sessionId,
      checkInAt: session.checkInAt,
      checkOutAt: session.checkOutAt,
      status: session.status,
    })),
  };
}
