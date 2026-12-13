import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import type { Attendance, AttendanceStatus } from "../models";
import { synchronizeAttendanceMutation } from "./sync";
import { attendanceKeys } from "./keys";

describe("attendance query cache synchronization", () => {
  it("immediately updates status & today caches and invalidates history/month queries", () => {
    const client = new QueryClient();
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const attendance: Attendance = {
      id: "att-100",
      workDate: "2026-12-13",
      attendanceStatus: "INCOMPLETE",
      totalWorkedMinutes: 0,
      totalBreakMinutes: 0,
      lateByMinutes: 0,
      overtimeMinutes: 0,
      activeSession: true,
      sessions: [
        {
          sessionId: "s-1",
          checkInAt: "2026-12-13T03:35:00Z",
          checkOutAt: null,
          status: "OPEN",
          checkInDistanceMeters: 10,
          checkOutDistanceMeters: 0,
        },
      ],
    };

    synchronizeAttendanceMutation(client, attendance);

    expect(client.getQueryData(attendanceKeys.myToday("2026-12-13"))).toEqual(attendance);
    expect(client.getQueryData<AttendanceStatus>(attendanceKeys.myStatus())).toEqual({
      activeSession: true,
      attendance,
      lastCheckInAt: "2026-12-13T03:35:00Z",
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attendanceKeys.myStatus() });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: attendanceKeys.myToday("2026-12-13"),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attendanceKeys.myHistories() });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: attendanceKeys.myMonths() });
  });
});
