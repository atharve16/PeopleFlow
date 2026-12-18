import { DailyAttendanceReport } from "@/components/attendance/daily-attendance-report";

export const metadata = { title: "Daily Hours Report | PeopleFlow Admin" };

export default function DailyHoursReportPage() {
  return <DailyAttendanceReport kind="hours" />;
}
