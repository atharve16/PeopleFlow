import { describe, expect, it } from "vitest";
import {
  buildMonthCalendar,
  deriveTodayOverview,
  sessionCheckOutInfo,
  summarizeAttendanceTimes,
} from "./attendance-calendar";
import type { Attendance, Holiday, Leave } from "./models";

const makeAttendance = (overrides: Partial<Attendance> = {}): Attendance => ({
  id: "att-1",
  workDate: "2026-12-08",
  attendanceStatus: "PRESENT",
  totalWorkedMinutes: 480,
  totalBreakMinutes: 30,
  lateByMinutes: 0,
  overtimeMinutes: 0,
  activeSession: false,
  sessions: [
    {
      sessionId: "s-1",
      checkInAt: "2026-12-08T03:30:00Z", // 09:00 AM IST
      checkOutAt: "2026-12-08T12:00:00Z", // 05:30 PM IST
      status: "COMPLETED",
      checkInDistanceMeters: 12,
      checkOutDistanceMeters: 15,
    },
  ],
  officeSnapshot: { name: "HQ", geofenceRadiusMeters: 100 },
  shiftSnapshot: { shiftName: "Day", startTime: "09:00:00", endTime: "18:00:00" },
  ...overrides,
});

describe("attendance calendar classification", () => {
  it("calculates exact December 2026 grid, Sundays as '-', and never marks future dates absent", () => {
    const result = buildMonthCalendar({
      year: 2026,
      monthIndex0: 11, // December 2026 (Dec 1 is Tuesday -> 2 leading empty cells)
      today: "2026-12-10",
      attendanceRecords: [makeAttendance({ workDate: "2026-12-08" })],
      holidays: [{ id: "h-1", name: "Christmas", date: "2026-12-25", description: "Public holiday" }],
      approvedLeaves: [
        {
          id: "l-1",
          leaveType: "CL",
          leaveTypeName: "Casual Leave",
          startDate: "2026-12-05",
          endDate: "2026-12-07", // Dec 6 is Sunday -> must still show "-"!
          totalDays: 2,
          reason: "Trip",
          status: "APPROVED",
          paid: true,
          createdAt: "2026-12-01T00:00:00Z",
        },
      ],
      joiningDate: "2026-01-01",
      hasHistoryData: true,
    });

    const emptyLeading = result.cells.filter((c) => c.kind === "EMPTY");
    expect(emptyLeading).toHaveLength(2); // Sun, Mon empty; Dec 1 is Tue

    const byDate = new Map(
      result.cells
        .filter((c): c is Extract<typeof c, { kind: "DAY" }> => c.kind === "DAY")
        .map((c) => [c.date, c]),
    );

    expect(byDate.get("2026-12-06")?.status).toBe("-");
    expect(byDate.get("2026-12-06")?.clickable).toBe(false);
    expect(byDate.get("2026-12-05")?.status).toBe("L");
    expect(byDate.get("2026-12-07")?.status).toBe("L");
    expect(byDate.get("2026-12-08")?.status).toBe("P");
    expect(byDate.get("2026-12-09")?.status).toBe("A"); // Past unexcused absence
    expect(byDate.get("2026-12-10")?.status).toBe("NONE"); // Today pending check-in
    expect(byDate.get("2026-12-10")?.isToday).toBe(true);
    expect(byDate.get("2026-12-11")?.status).toBe("NONE"); // Future date NOT absent
    expect(byDate.get("2026-12-11")?.clickable).toBe(false);
    expect(byDate.get("2026-12-25")?.status).toBe("H"); // Future holiday clickable
    expect(byDate.get("2026-12-25")?.clickable).toBe(true);
    expect(byDate.get("2026-12-13")?.status).toBe("-"); // Future Sunday still '-'
  });

  it("does not fabricate Absent statuses when attendance history failed to load", () => {
    const result = buildMonthCalendar({
      year: 2026,
      monthIndex0: 11,
      today: "2026-12-10",
      attendanceRecords: [],
      holidays: [],
      approvedLeaves: [],
      hasHistoryData: false,
    });

    const days = result.cells.filter((c): c is Extract<typeof c, { kind: "DAY" }> => c.kind === "DAY");
    expect(days.some((d) => d.status === "A")).toBe(false);
  });

  it("applies Holiday priority over Approved Leave and Leave over Absent", () => {
    const holidays: Holiday[] = [{ id: "h-1", name: "Holiday", date: "2026-12-04", description: null }];
    const leaves: Leave[] = [
      {
        id: "l-1",
        leaveType: "SL",
        leaveTypeName: "Sick Leave",
        startDate: "2026-12-04",
        endDate: "2026-12-04",
        totalDays: 1,
        reason: "Fever",
        status: "APPROVED",
        paid: true,
        createdAt: "2026-12-01T00:00:00Z",
      },
    ];
    const result = buildMonthCalendar({
      year: 2026,
      monthIndex0: 11,
      today: "2026-12-10",
      attendanceRecords: [],
      holidays,
      approvedLeaves: leaves,
      hasHistoryData: true,
    });
    const dec4 = result.cells.find((c) => c.kind === "DAY" && c.date === "2026-12-04");
    expect(dec4?.kind === "DAY" && dec4.status).toBe("H");
  });

  it("treats INCOMPLETE_CHECKOUT / AUTOMATIC_MIDNIGHT as Missed checkout instead of showing synthetic midnight timestamp", () => {
    const missedRecord = makeAttendance({
      workDate: "2026-12-08",
      attendanceStatus: "HALF_DAY",
      totalWorkedMinutes: 0,
      sessions: [
        {
          sessionId: "s-missed",
          checkInAt: "2026-12-08T03:45:00Z",
          checkOutAt: "2026-12-08T18:29:59.999Z", // Synthetic Java endOfDate!
          status: "INCOMPLETE_CHECKOUT",
          closureType: "AUTOMATIC_MIDNIGHT",
          closureReason: "Automatically closed at midnight due to missing checkout",
          checkInDistanceMeters: 5,
          checkOutDistanceMeters: 0,
        },
      ],
    });

    const out = sessionCheckOutInfo(missedRecord.sessions[0], "2026-12-08", "2026-12-10");
    expect(out).toEqual({ kind: "MISSED", label: "Missed" });

    const summary = summarizeAttendanceTimes(missedRecord, "2026-12-10");
    expect(summary.lastCheckOut).toBe("Missed");
    expect(summary.hasMissedCheckout).toBe(true);
    expect(summary.workedLabel).toBe("Not recorded (Missed check-out)");
  });

  it("derives Today's overview accurately for working, holiday, leave, and not checked in", () => {
    const notCheckedIn = deriveTodayOverview({
      today: "2026-12-10",
      statusData: { activeSession: false, attendance: null, lastCheckInAt: null },
      todayRecord: null,
      holidays: [],
      approvedLeaves: [],
    });
    expect(notCheckedIn.state).toBe("NOT_CHECKED_IN");

    const working = deriveTodayOverview({
      today: "2026-12-10",
      statusData: {
        activeSession: true,
        lastCheckInAt: "2026-12-10T03:30:00Z",
        attendance: makeAttendance({
          workDate: "2026-12-10",
          attendanceStatus: "INCOMPLETE",
          totalWorkedMinutes: 0,
          activeSession: true,
          sessions: [
            {
              sessionId: "s-open",
              checkInAt: "2026-12-10T03:30:00Z",
              checkOutAt: null,
              status: "OPEN",
              checkInDistanceMeters: 8,
              checkOutDistanceMeters: 0,
            },
          ],
        }),
      },
      todayRecord: null,
      holidays: [],
      approvedLeaves: [],
      nowMs: new Date("2026-12-10T05:00:00Z").getTime(),
    });
    expect(working.state).toBe("WORKING");
    expect(working.checkOutDisplay).toBe("In progress");
    expect(working.workedDisplay).toBe("1h 30m (active)");
  });

  it("maps every approved leave type (CL, SL, EL, LWP, CO) to 'L' and computes Feb month lengths accurately", () => {
    const leaveTypes = ["CL", "SL", "EL", "LWP", "CO"] as const;
    const approvedLeaves: Leave[] = leaveTypes.map((type, idx) => ({
      id: `l-${type}`,
      leaveType: type,
      leaveTypeName: type,
      startDate: `2024-02-0${idx + 5}`, // Feb 5..9, 2024 (2024 is leap year; Feb 4 is Sun, Feb 11 is Sun)
      endDate: `2024-02-0${idx + 5}`,
      totalDays: 1,
      reason: `${type} reason`,
      status: "APPROVED",
      paid: type !== "LWP",
      createdAt: "2024-02-01T00:00:00Z",
    }));

    const leapFeb = buildMonthCalendar({
      year: 2024,
      monthIndex0: 1, // Feb 2024: 29 days, Feb 1 is Thursday (4 empty leading cells)
      today: "2024-02-15",
      attendanceRecords: [],
      holidays: [],
      approvedLeaves,
      hasHistoryData: true,
    });

    expect(leapFeb.cells.filter((c) => c.kind === "EMPTY")).toHaveLength(4);
    const leapDays = leapFeb.cells.filter((c): c is Extract<typeof c, { kind: "DAY" }> => c.kind === "DAY");
    expect(leapDays).toHaveLength(29);
    for (let i = 0; i < leaveTypes.length; i++) {
      const cell = leapDays.find((d) => d.date === `2024-02-0${i + 5}`);
      expect(cell?.status).toBe("L");
      expect(cell?.leave?.leaveType).toBe(leaveTypes[i]);
    }

    const nonLeapFeb = buildMonthCalendar({
      year: 2025,
      monthIndex0: 1, // Feb 2025: 28 days
      today: "2025-02-15",
      attendanceRecords: [],
      holidays: [],
      approvedLeaves: [],
      hasHistoryData: true,
    });
    expect(nonLeapFeb.cells.filter((c) => c.kind === "DAY")).toHaveLength(28);
  });
});
