import { expect, it } from "vitest";
import { backTarget } from "./navigation";

it("closes the selected detail before returning another primary tab to Home", () => {
  const empty = { attendanceDate: null, leaveId: null, payrollId: null };
  expect(backTarget("Attendance", { ...empty, attendanceDate: "2026-12-09" })).toBe("attendance");
  expect(backTarget("Payroll", { ...empty, payrollId: "pay-1" })).toBe("payroll");
  expect(backTarget("Leave", { ...empty, leaveId: "leave-1" })).toBe("leave");
  expect(backTarget("Notifications", empty)).toBe("home");
  expect(backTarget("Home", empty)).toBe("system");
});
