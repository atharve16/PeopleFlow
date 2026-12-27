// Frozen from the committed Java controller mappings. A new controller is not
// reachable through the browser until its method and path are reviewed here.
const routes: Record<string, readonly string[]> = {
  GET: [
    "admin/employees", "admin/employees/:id", "admin/employees/:id/attendance",
    "admin/employees/:id/salary", "admin/employees/:id/salary/history",
    "admin/employees/:id/leave-balance", "admin/employees/:id/work-assignments",
    "admin/work-assignments/:id",
    "admin/departments", "admin/departments/:id",
    "admin/shifts", "admin/shifts/:id",
    "admin/office-locations", "admin/office-locations/:id",
    "admin/attendance", "admin/attendance/summary", "admin/attendance/:id",
    "admin/attendance/reports/monthly", "admin/attendance/correction-requests",
    "admin/attendance/correction-requests/:id",
    "admin/leaves", "admin/leaves/:id",
    "admin/leave-allocation/employees/:id/balances", "admin/leave-allocation/employees/:id/history",
    "admin/leave-allocation/policies", "admin/leave-allocation/dashboard",
    "admin/holidays", "admin/holidays/:id",
    "admin/payroll", "admin/payroll/:id",
    "admin/reports/attendance/excel",
    ...["attendance", "leave", "payroll", "employee_summary", "complete_monthly_report"].map((type) => `admin/reports/${type}`),
  ],
  POST: [
    "admin/employees", "admin/employees/:id/work-assignments",
    "admin/departments", "admin/shifts", "admin/office-locations",
    "admin/attendance/correction-requests/:id/approve", "admin/attendance/correction-requests/:id/reject",
    "admin/leave-allocation/employees/:id/allocations",
    "admin/holidays", "admin/payroll/generate",
  ],
  PUT: [
    "admin/employees/:id/salary", "admin/employees/:id/leave-balance",
    "admin/leave-allocation/policies/company", "admin/leave-allocation/employees/:id/policies",
  ],
  PATCH: [
    "admin/employees/:id", "admin/employees/:id/deactivate", "admin/employees/:id/reactivate",
    "admin/departments/:id", "admin/departments/:id/deactivate", "admin/departments/:id/reactivate",
    "admin/shifts/:id", "admin/shifts/:id/deactivate", "admin/shifts/:id/reactivate",
    "admin/office-locations/:id", "admin/office-locations/:id/deactivate", "admin/office-locations/:id/reactivate",
    "admin/work-assignments/:id/end", "admin/attendance/:id/correction",
    "admin/leaves/:id/approve", "admin/leaves/:id/reject",
    "admin/holidays/:id", "admin/holidays/:id/deactivate",
    "admin/payroll/:id", "admin/payroll/:id/review", "admin/payroll/:id/finalize", "admin/payroll/:id/pay",
  ],
  DELETE: [],
};

const id = /^[A-Za-z0-9_-]{1,100}$/;
export function allowedAdminRoute(method: string, path: readonly string[]): boolean {
  if (!routes[method] || path.length === 0 || path.some((part) => !part || part === "." || part === ".." || /[/\\%\x00-\x1f]/.test(part))) return false;
  return routes[method].some((template) => {
    const parts = template.split("/");
    return parts.length === path.length && parts.every((part, index) => part === ":id" ? id.test(path[index]) : part === path[index]);
  });
}

export const allowedAdminRouteCount = Object.values(routes).reduce((count, paths) => count + paths.length, 0);

const employeeRoutes: Record<string, readonly string[]> = {
  GET: [
    "employees/me", "attendance/me", "attendance/me/status", "attendance/me/history", "attendance/me/punches/:id",
    "attendance/correction-requests/my",
    "leaves/me", "leaves/me/balance", "leaves/me/period-balance",
    "holidays", "holidays/upcoming", "payroll/me", "payroll/me/:id",
    "notifications", "notifications/unread-count",
  ],
  POST: ["attendance/check-in", "attendance/check-out", "attendance/correction-requests", "attendance/correction-requests/:id/cancel", "leaves"],
  PATCH: ["leaves/:id/cancel", "notifications/:id/read", "notifications/read-all"],
};

export function allowedEmployeeRoute(method: string, path: readonly string[]): boolean {
  if (!employeeRoutes[method] || path.length === 0 || path.some((part) => !part || part === "." || part === ".." || /[/\\%\x00-\x1f]/.test(part))) return false;
  return employeeRoutes[method].some((template) => {
    const parts = template.split("/");
    return parts.length === path.length && parts.every((part, index) => part === ":id" ? id.test(path[index]) : part === path[index]);
  });
}

export function businessRouteTemplate(method: string, path: readonly string[]): string {
  const template = [...(routes[method] ?? []), ...(employeeRoutes[method] ?? [])].find((candidate) => {
    const parts = candidate.split("/");
    return parts.length === path.length && parts.every((part, index) => part === ":id" ? id.test(path[index]) : part === path[index]);
  });
  return template ? `/api/v1/${template}` : "/api/v1/[unmatched]";
}
