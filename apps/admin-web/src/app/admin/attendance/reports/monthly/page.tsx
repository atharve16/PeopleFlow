import { MonthlyReport } from "@/components/attendance/monthly-report";

export const metadata = { title: "Monthly Attendance Report | PeopleFlow Admin" };

export default function MonthlyAttendanceReportPage() {
  return <MonthlyReport kind="status" />;
}
