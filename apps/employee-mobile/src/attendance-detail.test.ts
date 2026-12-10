import { expect, it } from "vitest";
import type { Attendance } from "./models";
import { attendanceDayDetails } from "./attendance-detail";

it("prepares Java attendance day and session fields without changing LocalDate or Instants", () => {
  const response: Attendance = {
    id: "attendance-1", workDate: "2026-12-09", attendanceStatus: "PRESENT",
    totalWorkedMinutes: 480, totalBreakMinutes: 30, lateByMinutes: 0, overtimeMinutes: 0,
    activeSession: false, officeSnapshot: { name: "Main office", geofenceRadiusMeters: 100 },
    shiftSnapshot: { shiftName: "Day", startTime: "09:00", endTime: "18:00" },
    sessions: [{ sessionId: "session-1", checkInAt: "2026-12-09T03:30:00Z", checkOutAt: "2026-12-09T12:00:00Z", status: "CLOSED", checkInDistanceMeters: 4, checkOutDistanceMeters: 7 }],
  };
  expect(attendanceDayDetails(response)).toEqual({
    date: "2026-12-09", status: "PRESENT", workedMinutes: 480, activeSession: false,
    office: "Main office", shift: "Day", sessions: [{ id: "session-1", checkInAt: "2026-12-09T03:30:00Z", checkOutAt: "2026-12-09T12:00:00Z", status: "CLOSED" }],
  });
});
