import type { Payroll } from "./models";
import { money } from "./validation";

export function payslipIdentity(payroll: Payroll) {
  return {
    employee: `${payroll.employeeName} (${payroll.employeeCode})`,
    department: payroll.department,
    monthlyFixedSalary: money(payroll.monthlyFixedSalary),
  };
}
