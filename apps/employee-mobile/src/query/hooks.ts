import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { business } from "../api";
import { ApiError } from "../errors";
import { monthDateRange, setCompanyTimeZone } from "../attendance-time";
import type {
  Attendance,
  AttendanceStatus,
  Balance,
  Correction,
  Holiday,
  Leave,
  Notification,
  Page,
  Payroll,
  PayrollPage,
  PeriodBalance,
  Profile,
} from "../models";
import {
  attendanceKeys,
  employeeKeys,
  holidayKeys,
  leaveKeys,
  notificationKeys,
  payrollKeys,
  type AttendanceHistoryQueryParams,
} from "./keys";
import { synchronizeAttendanceMutation } from "./sync";

export { synchronizeAttendanceMutation };

export type GpsPayload = {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
};
export type PunchPayload = GpsPayload & { idempotencyKey: string };

async function sendPunch(path: "attendance/check-in" | "attendance/check-out", payload: PunchPayload): Promise<Attendance> {
  const { idempotencyKey, ...gps } = payload;
  const result = await business<Attendance>(path, "POST", gps, idempotencyKey);
  if (!result || typeof result.id !== "string" || typeof result.workDate !== "string" ||
      typeof result.activeSession !== "boolean" || !Array.isArray(result.sessions))
    throw new ApiError(200, "UNREADABLE_RESPONSE", "Attendance response could not be verified.");
  return result;
}

export function useMyProfile(enabled = true) {
  return useQuery({
    queryKey: employeeKeys.me(),
    queryFn: () => business<Profile>("employees/me"),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useMyAttendanceStatus(enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.myStatus(),
    queryFn: async ({ signal }) => {
      const status = await business<AttendanceStatus>("attendance/me/status", "GET", undefined, undefined, signal);
      setCompanyTimeZone(status.companyTimeZone);
      return status;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnReconnect: true,
    enabled,
  });
}

export function useMyTodayAttendance(date: string, enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.myToday(date),
    queryFn: () => business<Attendance | null>(`attendance/me?date=${date}`),
    enabled: enabled && Boolean(date),
  });
}

export function useMyAttendanceHistory(params: AttendanceHistoryQueryParams = {}, enabled = true) {
  const queryParams = new URLSearchParams();
  if (params.fromDate) queryParams.set("fromDate", params.fromDate);
  if (params.toDate) queryParams.set("toDate", params.toDate);
  queryParams.set("page", String(params.page ?? 0));
  queryParams.set("limit", String(params.limit ?? 15));
  queryParams.set("sortBy", params.sortBy ?? "workDate");
  queryParams.set("sortDirection", params.sortDirection ?? "desc");

  return useQuery({
    queryKey: attendanceKeys.myHistory(params),
    queryFn: () => business<Page<Attendance>>(`attendance/me/history?${queryParams.toString()}`),
    staleTime: 60_000,
    enabled,
  });
}

export function useMonthlyAttendanceData(year: number, monthIndex0: number, enabled = true) {
  const { monthKey, fromDate, toDate } = monthDateRange(year, monthIndex0);

  const historyQuery = useQuery({
    queryKey: [...attendanceKeys.myMonth(monthKey), "history"] as const,
    queryFn: () =>
      business<Page<Attendance>>(
        `attendance/me/history?fromDate=${fromDate}&toDate=${toDate}&page=0&limit=100&sortBy=workDate&sortDirection=asc`,
      ),
    staleTime: 60_000,
    enabled,
  });

  const holidaysQuery = useQuery({
    queryKey: holidayKeys.list(monthKey),
    queryFn: () => business<Holiday[]>(`holidays?fromDate=${fromDate}&toDate=${toDate}`),
    staleTime: 15 * 60_000,
    enabled,
  });

  const leavesQuery = useQuery({
    queryKey: leaveKeys.list({ scope: "approved-month", monthKey }),
    queryFn: () =>
      business<Page<Leave>>(
        `leaves/me?status=APPROVED&fromDate=${fromDate}&toDate=${toDate}&page=0&limit=100`,
      ),
    staleTime: 60_000,
    enabled,
  });

  return {
    monthKey,
    fromDate,
    toDate,
    historyQuery,
    holidaysQuery,
    leavesQuery,
    isLoading: historyQuery.isLoading || holidaysQuery.isLoading || leavesQuery.isLoading,
    isFetching: historyQuery.isFetching || holidaysQuery.isFetching || leavesQuery.isFetching,
    refetchAll: async () => {
      await Promise.all([
        historyQuery.refetch(),
        holidaysQuery.refetch(),
        leavesQuery.refetch(),
      ]);
    },
  };
}

export function useCheckInMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: PunchPayload) => sendPunch("attendance/check-in", payload),
    onSuccess: (attendance) => {
      void client.cancelQueries({ queryKey: attendanceKeys.myStatus() });
      synchronizeAttendanceMutation(client, attendance);
    },
  });
}

export function useCheckOutMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: PunchPayload) => sendPunch("attendance/check-out", payload),
    onSuccess: (attendance) => {
      void client.cancelQueries({ queryKey: attendanceKeys.myStatus() });
      synchronizeAttendanceMutation(client, attendance);
    },
  });
}

export function useMyAttendanceCorrections(enabled = true) {
  return useQuery({
    queryKey: attendanceKeys.myCorrections(),
    queryFn: () => business<Correction[]>("attendance/correction-requests/my"),
    enabled,
  });
}

export function useSubmitCorrectionMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      attendanceDate: string;
      missingPunch: string;
      reason: string;
      requestedCheckInTime?: string;
      requestedCheckOutTime?: string;
      requestedCheckOutDate?: string;
    }) => business<Correction>("attendance/correction-requests", "POST", payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: attendanceKeys.myCorrections() });
    },
  });
}

export function useCancelCorrectionMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      business<Correction>(`attendance/correction-requests/${id}/cancel`, "POST"),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: attendanceKeys.myCorrections() });
    },
  });
}

export function useLeaveBalances(enabled = true) {
  return useQuery({
    queryKey: leaveKeys.balances(),
    queryFn: () => business<Balance[]>("leaves/me/balance"),
    staleTime: 60_000,
    enabled,
  });
}

export function useMonthlyLeaveBalance(monthKey: string, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.periodBalance(monthKey),
    queryFn: () => business<PeriodBalance[]>(`leaves/me/period-balance?month=${monthKey}`),
    enabled: enabled && Boolean(monthKey),
  });
}

export function useMyLeaves(page = 0, limit = 15, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.list({ page, limit }),
    queryFn: () => business<Page<Leave>>(`leaves/me?page=${page}&limit=${limit}`),
    enabled,
  });
}

export function useMyApprovedLeavesForDate(date: string, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.list({ scope: "approved-day", date }),
    queryFn: () =>
      business<Page<Leave>>(
        `leaves/me?status=APPROVED&fromDate=${date}&toDate=${date}&page=0&limit=10`,
      ),
    enabled: enabled && Boolean(date),
  });
}

export function useApplyLeaveMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: { leaveType: string; startDate: string; endDate: string; reason: string }) =>
      business<Leave>("leaves", "POST", payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: leaveKeys.all });
    },
  });
}

export function useCancelLeaveMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => business<Leave>(`leaves/${id}/cancel`, "PATCH"),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: leaveKeys.all });
    },
  });
}

export function useHolidays(enabled = true) {
  return useQuery({
    queryKey: holidayKeys.list("all"),
    queryFn: () => business<Holiday[]>("holidays"),
    staleTime: 15 * 60_000,
    enabled,
  });
}

export function useHolidaysForDate(date: string, enabled = true) {
  return useQuery({
    queryKey: holidayKeys.list(`day-${date}`),
    queryFn: () => business<Holiday[]>(`holidays?fromDate=${date}&toDate=${date}`),
    staleTime: 15 * 60_000,
    enabled: enabled && Boolean(date),
  });
}

export function useUpcomingHolidays(enabled = true) {
  return useQuery({
    queryKey: holidayKeys.upcoming(),
    queryFn: () => business<Holiday[]>("holidays/upcoming"),
    staleTime: 15 * 60_000,
    enabled,
  });
}

export function useMyPayrollList(page = 0, limit = 15, enabled = true) {
  return useQuery({
    queryKey: payrollKeys.list(page, limit),
    queryFn: () => business<PayrollPage>(`payroll/me?page=${page}&limit=${limit}`),
    enabled,
  });
}

export function useMyPayrollDetail(id: string | null) {
  return useQuery({
    queryKey: payrollKeys.detail(id ?? ""),
    queryFn: () => business<Payroll>(`payroll/me/${id}`),
    enabled: Boolean(id),
  });
}

export function useNotifications(page = 0, limit = 20, enabled = true) {
  return useQuery({
    queryKey: notificationKeys.list(page, limit),
    queryFn: () => business<Page<Notification>>(`notifications?page=${page}&limit=${limit}`),
    enabled,
  });
}

export function useUnreadCount(enabled = true) {
  return useQuery({
    queryKey: notificationKeys.unreadCount(),
    queryFn: () => business<{ unreadCount: number }>("notifications/unread-count"),
    enabled,
  });
}

export function useMarkNotificationReadMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => business(`notifications/${id}/read`, "PATCH"),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => business("notifications/read-all", "PATCH"),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: notificationKeys.all });
    },
  });
}
