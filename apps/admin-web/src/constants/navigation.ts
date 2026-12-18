import {
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock3,
  FileDown,
  LayoutDashboard,
  MapPin,
  PartyPopper,
  Users,
  WalletCards,
} from "lucide-react";

import type { NavigationSection } from "@/types/navigation";

export const adminNavigation: NavigationSection[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    ],
  },
  {
    label: "Workforce",
    items: [
      { label: "Employees", href: "/admin/employees", icon: Users },
      { label: "Departments", href: "/admin/departments", icon: Building2 },
      {
        label: "Attendance",
        href: "/admin/attendance",
        icon: Clock3,
        children: [
          { label: "Attendance", href: "/admin/attendance", icon: ClipboardList },
          { label: "Daily hours report", href: "/admin/attendance/reports/daily-hours", icon: CalendarClock },
          { label: "Daily attendance status", href: "/admin/attendance/reports/daily-status", icon: ClipboardList },
          { label: "Correction requests", href: "/admin/attendance/correction-requests", icon: ClipboardList },
        ],
      },
      { label: "Shifts", href: "/admin/shifts", icon: CalendarClock },
      { label: "Office locations", href: "/admin/office-locations", icon: MapPin },
      {
        label: "Work assignments",
        href: "/admin/work-assignments",
        icon: BriefcaseBusiness,
      },
    ],
  },
  {
    label: "Time & pay",
    items: [
      { label: "Leaves", href: "/admin/leaves", icon: CalendarDays },
      { label: "Leave allocation", href: "/admin/leave-allocation", icon: CalendarDays },
      { label: "Holidays", href: "/admin/holidays", icon: PartyPopper },
      { label: "Payroll", href: "/admin/payroll", icon: WalletCards },
      { label: "Reports", href: "/admin/reports", icon: FileDown },
    ],
  },
];
