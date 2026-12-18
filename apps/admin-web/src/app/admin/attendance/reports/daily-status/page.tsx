import { DailyAttendanceReport } from "@/components/attendance/daily-attendance-report";

export const metadata = { title: "Daily Attendance Status Report | PeopleFlow Admin" };

export default function DailyAttendanceStatusReportPage() {
  return <DailyAttendanceReport kind="status" />;
}
