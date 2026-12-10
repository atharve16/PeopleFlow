import { describe, expect, it } from "vitest";
import type { Payroll } from "./models";
import { payslipIdentity } from "./payslip";

describe("Java employee payslip response", () => {
  it("prepares the identity and salary displayed by the payslip screen", () => {
    const response: Payroll = {
      id: "pay-1", employeeCode: "PF-012", employeeName: "Asha Rao", department: "Operations",
      payrollMonth: 11, payrollYear: 2026, monthlyFixedSalary: 50000,
      scheduledWorkingDays: 22, attendedDays: 20, paidLeaveDays: 1, unpaidLeaveDays: 1,
      salaryDeduction: 2272.73, earnings: [{ type: "BONUS", description: "Bonus", amount: 1000 }],
      deductions: [], totalEarnings: 51000, totalDeductions: 2272.73,
      netSalary: 48727.27, status: "PAID", finalizedAt: null, paidAt: "2026-12-02T10:00:00Z",
    };

    expect(payslipIdentity(response)).toEqual({
      employee: "Asha Rao (PF-012)",
      department: "Operations",
      monthlyFixedSalary: new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(50000),
    });
  });
});
