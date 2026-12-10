export type EmployeeTab = "Home" | "Attendance" | "Leave" | "Holidays" | "Payroll" | "Notifications" | "Profile";
export type DetailSelection = { attendanceDate: string | null; leaveId: string | null; payrollId: string | null };

export function backTarget(tab: EmployeeTab, detail: DetailSelection): "attendance" | "leave" | "payroll" | "home" | "system" {
  if (tab === "Attendance" && detail.attendanceDate) return "attendance";
  if (tab === "Leave" && detail.leaveId) return "leave";
  if (tab === "Payroll" && detail.payrollId) return "payroll";
  return tab === "Home" ? "system" : "home";
}
