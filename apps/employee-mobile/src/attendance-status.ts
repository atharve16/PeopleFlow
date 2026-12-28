import { ApiError } from "./errors";
import type { AttendanceStatus } from "./models";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

/** Validate the attendance fields used to authorize a punch before caching a 200 response. */
export function parseAttendanceStatus(value: unknown): AttendanceStatus {
  const status = value as Partial<AttendanceStatus> | null;
  if (!status || typeof status !== "object" || typeof status.activeSession !== "boolean" ||
      (status.attendance !== null && status.attendance !== undefined &&
        (typeof status.attendance !== "object" || typeof status.attendance.id !== "string" ||
          !datePattern.test(status.attendance.workDate) ||
          typeof status.attendance.activeSession !== "boolean" || !Array.isArray(status.attendance.sessions))) ||
      (status.activeSession && (!status.attendance || !status.attendance.activeSession)) ||
      (status.attendance && status.attendance.activeSession !== status.activeSession) ||
      (status.companyDate !== undefined && !datePattern.test(status.companyDate)) ||
      (status.companyTimeZone !== undefined && typeof status.companyTimeZone !== "string")) {
    throw new ApiError(200, "INVALID_ATTENDANCE_STATUS", "Attendance status response could not be verified. Refresh before punching.");
  }
  return { ...status, attendance: status.attendance ?? null,
    lastCheckInAt: typeof status.lastCheckInAt === "string" ? status.lastCheckInAt : null } as AttendanceStatus;
}
