import {
  elapsedMinutesSince,
  formatCalendarDate,
  formatDuration,
  formatTimeShort,
  monthDateRange,
  weekdayIndex,
} from "./attendance-time";
import type { Attendance, AttendanceSession, AttendanceStatus, Holiday, Leave } from "./models";

export type CalendarStatus = "P" | "A" | "H" | "L" | "-" | "NONE";

export type CalendarDayCell = {
  kind: "DAY";
  date: string;
  dayNumber: number;
  weekday: number; // 0 = Sunday .. 6 = Saturday
  status: CalendarStatus;
  clickable: boolean;
  isToday: boolean;
  isFuture: boolean;
  isSunday: boolean;
  hasMissedCheckout: boolean;
  isPartial: boolean;
  attendance: Attendance | null;
  holiday: Holiday | null;
  leave: Leave | null;
};

export type CalendarGridCell = { kind: "EMPTY"; key: string } | CalendarDayCell;

export type MonthSummary = {
  present: number;
  absent: number;
  holidays: number;
  leaves: number;
  sundays: number;
};

export type TodayOverviewState =
  | "WORKING"
  | "COMPLETED"
  | "INCOMPLETE_CHECKOUT"
  | "ON_LEAVE"
  | "HOLIDAY"
  | "WEEKLY_OFF"
  | "ABSENT"
  | "NOT_CHECKED_IN";

export type TodayOverview = {
  state: TodayOverviewState;
  label: string;
  description: string;
  checkInDisplay: string;
  checkOutDisplay: string;
  workedDisplay: string;
  sessionStateLabel: string;
  hasMissedCheckout: boolean;
  officeName: string | null;
  shiftName: string | null;
  shiftHours: string | null;
  holiday: Holiday | null;
  leave: Leave | null;
  attendance: Attendance | null;
};

export function isIncompleteCheckoutSession(session: AttendanceSession): boolean {
  return (
    session.status === "INCOMPLETE_CHECKOUT" ||
    session.closureType === "AUTOMATIC_MIDNIGHT"
  );
}

export function isAttendanceMissingCheckout(record: Attendance, today: string): boolean {
  if (record.attendanceStatus === "HALF_DAY") {
    return record.sessions.some((s) => isIncompleteCheckoutSession(s));
  }
  return record.sessions.some((session) => {
    if (isIncompleteCheckoutSession(session)) return true;
    if (!session.checkOutAt && record.workDate < today) return true;
    return false;
  });
}

export function sessionCheckOutInfo(
  session: AttendanceSession,
  workDate: string,
  today: string,
): { kind: "TIME" | "ACTIVE" | "MISSED"; label: string } {
  if (isIncompleteCheckoutSession(session)) {
    return { kind: "MISSED", label: "Missed" };
  }
  if (session.checkOutAt) {
    return { kind: "TIME", label: formatTimeShort(session.checkOutAt) };
  }
  if (workDate < today) {
    return { kind: "MISSED", label: "Missed" };
  }
  return { kind: "ACTIVE", label: "In progress" };
}

export function sessionDurationLabel(
  session: AttendanceSession,
  workDate: string,
  today: string,
  nowMs: number = Date.now(),
): string {
  const checkout = sessionCheckOutInfo(session, workDate, today);
  if (checkout.kind === "MISSED") {
    return "Not recorded";
  }
  if (checkout.kind === "ACTIVE") {
    return `${formatDuration(elapsedMinutesSince(session.checkInAt, nowMs))} (live)`;
  }
  const inMs = new Date(session.checkInAt).getTime();
  const outMs = session.checkOutAt ? new Date(session.checkOutAt).getTime() : NaN;
  if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs <= inMs) {
    return "0m";
  }
  return formatDuration(Math.round((outMs - inMs) / 60_000));
}

export function summarizeAttendanceTimes(
  record: Attendance,
  today: string,
  nowMs: number = Date.now(),
): {
  firstCheckIn: string;
  lastCheckOut: string;
  workedLabel: string;
  hasMissedCheckout: boolean;
} {
  const sessions = record.sessions ?? [];
  if (sessions.length === 0) {
    return {
      firstCheckIn: "—",
      lastCheckOut: "—",
      workedLabel: record.totalWorkedMinutes > 0 ? formatDuration(record.totalWorkedMinutes) : "0m",
      hasMissedCheckout: false,
    };
  }

  const sorted = [...sessions].sort(
    (a, b) => new Date(a.checkInAt).getTime() - new Date(b.checkInAt).getTime(),
  );
  const firstSession = sorted[0];
  const lastSession = sorted[sorted.length - 1];
  const lastOutInfo = sessionCheckOutInfo(lastSession, record.workDate, today);
  const hasMissedCheckout = isAttendanceMissingCheckout(record, today);

  let workedLabel: string;
  if (record.activeSession) {
    const completedMins = Math.max(0, record.totalWorkedMinutes);
    const openSession = sorted.find((s) => s.status === "OPEN" && !s.checkOutAt);
    const liveMins = openSession ? elapsedMinutesSince(openSession.checkInAt, nowMs) : 0;
    workedLabel = `${formatDuration(completedMins + liveMins)} (active)`;
  } else if (hasMissedCheckout && record.totalWorkedMinutes <= 0) {
    workedLabel = "Not recorded (Missed check-out)";
  } else {
    workedLabel = formatDuration(record.totalWorkedMinutes);
  }

  return {
    firstCheckIn: formatTimeShort(firstSession.checkInAt),
    lastCheckOut: lastOutInfo.label,
    workedLabel,
    hasMissedCheckout,
  };
}

export function buildMonthCalendar(input: {
  year: number;
  monthIndex0: number;
  today: string;
  attendanceRecords: Attendance[];
  holidays: Holiday[];
  approvedLeaves: Leave[];
  joiningDate?: string | null;
  hasHistoryData: boolean;
}): {
  monthKey: string;
  fromDate: string;
  toDate: string;
  cells: CalendarGridCell[];
  summary: MonthSummary;
} {
  const { monthKey, fromDate, toDate, daysInMonth, firstWeekday } = monthDateRange(
    input.year,
    input.monthIndex0,
  );

  const attendanceByDate = new Map<string, Attendance>();
  for (const rec of input.attendanceRecords) {
    if (rec?.workDate) attendanceByDate.set(rec.workDate, rec);
  }

  const holidayByDate = new Map<string, Holiday>();
  for (const holiday of input.holidays) {
    if (holiday?.date) holidayByDate.set(holiday.date.slice(0, 10), holiday);
  }

  const leaveByDate = new Map<string, Leave>();
  for (const leave of input.approvedLeaves) {
    if (leave?.status !== "APPROVED") continue;
    const start = leave.startDate.slice(0, 10);
    const end = leave.endDate.slice(0, 10);
    for (let day = 1; day <= daysInMonth; day++) {
      const dateIso = `${monthKey}-${String(day).padStart(2, "0")}`;
      if (dateIso >= start && dateIso <= end && !leaveByDate.has(dateIso)) {
        leaveByDate.set(dateIso, leave);
      }
    }
  }

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ kind: "EMPTY", key: `empty-${monthKey}-${i}` });
  }

  const summary: MonthSummary = {
    present: 0,
    absent: 0,
    holidays: 0,
    leaves: 0,
    sundays: 0,
  };

  for (let day = 1; day <= daysInMonth; day++) {
    const dateIso = `${monthKey}-${String(day).padStart(2, "0")}`;
    const weekday = weekdayIndex(dateIso);
    const isSunday = weekday === 0;
    const isToday = dateIso === input.today;
    const isFuture = dateIso > input.today;
    const isBeforeJoining = Boolean(input.joiningDate && dateIso < input.joiningDate.slice(0, 10));

    const holiday = holidayByDate.get(dateIso) ?? null;
    const leave = leaveByDate.get(dateIso) ?? null;
    const attendance = attendanceByDate.get(dateIso) ?? null;

    let status: CalendarStatus = "NONE";
    let clickable = false;

    // Classification priority:
    // 1. Sunday -> - (not clickable)
    // 2. Applicable holiday -> H
    // 3. Approved leave -> L
    // 4. Valid attendance -> P (or A if backend explicitly marked ABSENT)
    // 5. Future / today pending / pre-joining / unavailable history -> NONE
    // 6. Confirmed past absence -> A
    if (isSunday) {
      status = "-";
      clickable = false;
      summary.sundays += 1;
    } else if (holiday) {
      status = "H";
      clickable = true;
      summary.holidays += 1;
    } else if (leave) {
      status = "L";
      clickable = true;
      summary.leaves += 1;
    } else if (attendance) {
      if (attendance.attendanceStatus === "ABSENT") {
        status = "A";
        clickable = true;
        summary.absent += 1;
      } else if (attendance.attendanceStatus === "HOLIDAY") {
        status = "H";
        clickable = true;
        summary.holidays += 1;
      } else if (attendance.attendanceStatus === "ON_LEAVE") {
        status = "L";
        clickable = true;
        summary.leaves += 1;
      } else {
        status = "P";
        clickable = true;
        summary.present += 1;
      }
    } else if (!isFuture && !isToday && !isBeforeJoining && input.hasHistoryData) {
      status = "A";
      clickable = true;
      summary.absent += 1;
    }

    const hasMissedCheckout = attendance ? isAttendanceMissingCheckout(attendance, input.today) : false;
    const isPartial =
      attendance?.attendanceStatus === "PARTIAL" ||
      attendance?.attendanceStatus === "HALF_DAY";

    cells.push({
      kind: "DAY",
      date: dateIso,
      dayNumber: day,
      weekday,
      status,
      clickable,
      isToday,
      isFuture,
      isSunday,
      hasMissedCheckout,
      isPartial,
      attendance,
      holiday,
      leave,
    });
  }

  return { monthKey, fromDate, toDate, cells, summary };
}

export function deriveTodayOverview(input: {
  today: string;
  statusData: AttendanceStatus | null;
  todayRecord: Attendance | null;
  holidays: Holiday[];
  approvedLeaves: Leave[];
  nowMs?: number;
}): TodayOverview {
  const nowMs = input.nowMs ?? Date.now();
  const attendance = input.statusData?.attendance ?? input.todayRecord ?? null;
  const isActive = Boolean(input.statusData?.activeSession || attendance?.activeSession);
  const holiday = input.holidays.find((h) => h.date?.slice(0, 10) === input.today) ?? null;
  const leave =
    input.approvedLeaves.find(
      (l) =>
        l.status === "APPROVED" &&
        l.startDate.slice(0, 10) <= input.today &&
        l.endDate.slice(0, 10) >= input.today,
    ) ?? null;
  const isSunday = weekdayIndex(input.today) === 0;

  const officeName = attendance?.officeSnapshot?.name ?? null;
  const shiftName = attendance?.shiftSnapshot?.shiftName ?? null;
  const shiftHours =
    attendance?.shiftSnapshot?.startTime && attendance?.shiftSnapshot?.endTime
      ? `${attendance.shiftSnapshot.startTime.slice(0, 5)} – ${attendance.shiftSnapshot.endTime.slice(0, 5)}`
      : null;

  if (attendance && (isActive || (attendance.sessions && attendance.sessions.length > 0))) {
    const times = summarizeAttendanceTimes(attendance, input.today, nowMs);
    if (isActive) {
      return {
        state: "WORKING",
        label: "Currently working",
        description: `Checked in at ${times.firstCheckIn}. Active session in progress.`,
        checkInDisplay: times.firstCheckIn,
        checkOutDisplay: "In progress",
        workedDisplay: times.workedLabel,
        sessionStateLabel: `${attendance.sessions.length} active session`,
        hasMissedCheckout: false,
        officeName,
        shiftName,
        shiftHours,
        holiday,
        leave,
        attendance,
      };
    }

    if (times.hasMissedCheckout) {
      return {
        state: "INCOMPLETE_CHECKOUT",
        label: "Incomplete check-out",
        description: "Check-in was recorded, but check-out was missed.",
        checkInDisplay: times.firstCheckIn,
        checkOutDisplay: "Missed",
        workedDisplay: times.workedLabel,
        sessionStateLabel: "Check-out missed",
        hasMissedCheckout: true,
        officeName,
        shiftName,
        shiftHours,
        holiday,
        leave,
        attendance,
      };
    }

    return {
      state: "COMPLETED",
      label: attendance.attendanceStatus === "PARTIAL" ? "Partial attendance" : "Completed",
      description:
        attendance.attendanceStatus === "PARTIAL"
          ? "Checked out before full scheduled shift hours."
          : "Attendance completed for today.",
      checkInDisplay: times.firstCheckIn,
      checkOutDisplay: times.lastCheckOut,
      workedDisplay: times.workedLabel,
      sessionStateLabel: `${attendance.sessions.length} completed session(s)`,
      hasMissedCheckout: false,
      officeName,
      shiftName,
      shiftHours,
      holiday,
      leave,
      attendance,
    };
  }

  if (attendance?.attendanceStatus === "ABSENT") {
    return {
      state: "ABSENT",
      label: "Absent",
      description: "Marked absent for today.",
      checkInDisplay: "—",
      checkOutDisplay: "—",
      workedDisplay: "0m",
      sessionStateLabel: "No punches recorded",
      hasMissedCheckout: false,
      officeName,
      shiftName,
      shiftHours,
      holiday,
      leave,
      attendance,
    };
  }

  if (holiday) {
    return {
      state: "HOLIDAY",
      label: "Company holiday",
      description: holiday.name + (holiday.description ? ` — ${holiday.description}` : ""),
      checkInDisplay: "—",
      checkOutDisplay: "—",
      workedDisplay: "—",
      sessionStateLabel: `Holiday · ${formatCalendarDate(input.today)}`,
      hasMissedCheckout: false,
      officeName,
      shiftName,
      shiftHours,
      holiday,
      leave,
      attendance: null,
    };
  }

  if (leave) {
    return {
      state: "ON_LEAVE",
      label: "On approved leave",
      description: `${leave.leaveTypeName} (${leave.leaveType}) approved for today.`,
      checkInDisplay: "—",
      checkOutDisplay: "—",
      workedDisplay: "—",
      sessionStateLabel: `${leave.leaveType} · Approved`,
      hasMissedCheckout: false,
      officeName,
      shiftName,
      shiftHours,
      holiday,
      leave,
      attendance: null,
    };
  }

  if (isSunday) {
    return {
      state: "WEEKLY_OFF",
      label: "Sunday (Weekly off)",
      description: "Scheduled weekly off day. Enjoy your rest day.",
      checkInDisplay: "—",
      checkOutDisplay: "—",
      workedDisplay: "—",
      sessionStateLabel: "Weekly off",
      hasMissedCheckout: false,
      officeName,
      shiftName,
      shiftHours,
      holiday,
      leave,
      attendance: null,
    };
  }

  return {
    state: "NOT_CHECKED_IN",
    label: "Not checked in",
    description: "You have not checked in yet today.",
    checkInDisplay: "—",
    checkOutDisplay: "—",
    workedDisplay: "0m",
    sessionStateLabel: "Ready to check in",
    hasMissedCheckout: false,
    officeName,
    shiftName,
    shiftHours,
    holiday,
    leave,
    attendance: null,
  };
}
