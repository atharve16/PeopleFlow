import {
  BadgeDollarSign,
  BriefcaseBusiness,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  Clock3,
  LayoutDashboard,
  MapPin,
  PartyPopper,
  Settings,
  Timer,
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
          { label: "Monthly reports", href: "/admin/attendance/reports/monthly", icon: CalendarDays },
          { label: "Working hours", href: "/admin/attendance/reports/working-hours", icon: CalendarClock },
          { label: "Overtime & late", href: "/admin/attendance/reports/overtime-late", icon: Timer },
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
      { label: "Holidays", href: "/admin/holidays", icon: PartyPopper },
      { label: "Payroll", href: "/admin/payroll", icon: WalletCards },
      { label: "Bonuses", href: "/admin/bonuses", icon: BadgeDollarSign },
    ],
  },
  {
    label: "System",
    items: [{ label: "Settings", href: "/admin/settings", icon: Settings }],
  },
];
