import { MonthlyReport } from "@/components/attendance/monthly-report";

export const metadata = { title: "Working Hours Report | PeopleFlow Admin" };

export default function WorkingHoursReportPage() {
  return <MonthlyReport kind="hours" />;
}
