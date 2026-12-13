export type AttendanceHistoryQueryParams = {
  fromDate?: string;
  toDate?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortDirection?: "asc" | "desc";
};

export const attendanceKeys = {
  all: ["attendance"] as const,
  me: () => [...attendanceKeys.all, "me"] as const,
  myStatus: () => [...attendanceKeys.me(), "status"] as const,
  myToday: (date: string) => [...attendanceKeys.me(), "today", date] as const,
  myHistories: () => [...attendanceKeys.me(), "history"] as const,
  myHistory: (params?: AttendanceHistoryQueryParams) =>
    [...attendanceKeys.myHistories(), params ?? {}] as const,
  myMonths: () => [...attendanceKeys.me(), "month"] as const,
  myMonth: (monthKey: string) => [...attendanceKeys.myMonths(), monthKey] as const,
  myCorrections: () => [...attendanceKeys.me(), "corrections"] as const,
};

export const holidayKeys = {
  all: ["holidays"] as const,
  list: (scope?: string) => [...holidayKeys.all, "list", scope ?? "all"] as const,
  upcoming: () => [...holidayKeys.all, "upcoming"] as const,
};

export const leaveKeys = {
  all: ["leaves"] as const,
  balances: () => [...leaveKeys.all, "balances"] as const,
  periodBalance: (month: string) => [...leaveKeys.all, "period-balance", month] as const,
  lists: () => [...leaveKeys.all, "list"] as const,
  list: (params: Record<string, unknown>) => [...leaveKeys.lists(), params] as const,
};

export const payrollKeys = {
  all: ["payroll"] as const,
  list: (page: number, limit: number) => [...payrollKeys.all, "list", page, limit] as const,
  detail: (id: string) => [...payrollKeys.all, "detail", id] as const,
};

export const notificationKeys = {
  all: ["notifications"] as const,
  list: (page: number, limit: number) => [...notificationKeys.all, "list", page, limit] as const,
  unreadCount: () => [...notificationKeys.all, "unread-count"] as const,
};

export const employeeKeys = {
  me: () => ["employees", "me"] as const,
};
