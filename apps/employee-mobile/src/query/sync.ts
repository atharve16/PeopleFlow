import type { QueryClient } from "@tanstack/react-query";
import type { Attendance, AttendanceStatus } from "../models";
import { attendanceKeys } from "./keys";

export function synchronizeAttendanceMutation(client: QueryClient, attendance: Attendance) {
  const latestCheckIn =
    attendance.sessions && attendance.sessions.length > 0
      ? attendance.sessions
          .map((s) => s.checkInAt)
          .filter(Boolean)
          .sort()
          .at(-1) ?? null
      : null;

  client.setQueryData(attendanceKeys.myToday(attendance.workDate), attendance);
  client.setQueryData<AttendanceStatus>(attendanceKeys.myStatus(), (prev) => ({
    activeSession: attendance.activeSession,
    attendance,
    lastCheckInAt: latestCheckIn ?? prev?.lastCheckInAt ?? null,
    ...(prev?.companyDate ? { companyDate: prev.companyDate } : {}),
    ...(prev?.companyTimeZone ? { companyTimeZone: prev.companyTimeZone } : {}),
  }));

  // The mutation response already contains the new attendance state. Avoid an
  // immediate status GET replacing it with an older in-flight response.
  void client.invalidateQueries({ queryKey: attendanceKeys.myHistories() });
  void client.invalidateQueries({ queryKey: attendanceKeys.myMonths() });
}
