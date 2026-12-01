# Admin route implementation map

Source root: legacy `src/app/(admin)/admin/` **current working tree**. Proposed target root: `new-hrms/apps/admin-web/src/app/(admin)/admin/`. The target uses the same URL paths and relative route files; this is a planning map, not a completed migration. Route files are Server Component wrappers or redirects; their imported interactive screens are client-side. `S` means a `Suspense` skeleton wrapper. Every route below has a corresponding legacy `page.tsx` in the inspected working tree. Frontend `HEAD e667dd8` has 34 of these 35 routes: `/admin/reports` and its sidebar link are uncommitted. See `ADMIN_MIGRATION_DECISIONS_REQUIRED.md` before selecting migration source. API keys refer to sections of `ADMIN_API_DEPENDENCY_MAP.md`; actions in dialogs/panels are included.

| # | URL | Relative `page.tsx` (legacy → target) | Screen / behavior | API groups |
| ---: | --- | --- | --- | --- |
| 1 | `/admin` | `page.tsx` | Redirect to `/admin/dashboard` | None |
| 2 | `/admin/dashboard` | `dashboard/page.tsx` | `dashboard/dashboard-client.tsx`; 8 widgets | Dashboard |
| 3 | `/admin/employees` | `employees/page.tsx` | `EmployeeDirectory` (S), filters, responsive records | Employees, departments |
| 4 | `/admin/employees/new` | `employees/new/page.tsx` | `EmployeeForm` create | Employees, departments |
| 5 | `/admin/employees/[employeeId]` | `employees/[employeeId]/page.tsx` | `EmployeeDetailScreen` (S); profile, assignment, attendance, leave balance, salary tabs/panels | Employees, departments, assignments, attendance, leaves, payroll |
| 6 | `/admin/employees/[employeeId]/edit` | `employees/[employeeId]/edit/page.tsx` | `EmployeeEditScreen` + `EmployeeForm` | Employees, departments |
| 7 | `/admin/departments` | `departments/page.tsx` | `DepartmentDirectory` (S) | Departments, employees |
| 8 | `/admin/departments/new` | `departments/new/page.tsx` | `DepartmentForm` create | Departments, employees |
| 9 | `/admin/departments/[departmentId]` | `departments/[departmentId]/page.tsx` | `DepartmentDetailScreen` (S) | Departments, employees |
| 10 | `/admin/departments/[departmentId]/edit` | `departments/[departmentId]/edit/page.tsx` | `DepartmentEditScreen` + `DepartmentForm` | Departments, employees |
| 11 | `/admin/attendance` | `attendance/page.tsx` | `AdminAttendanceDirectory`; summary, filters, table/cards, correction-request review dialog | Attendance, departments, offices, shifts, employees |
| 12 | `/admin/attendance/[attendanceId]` | `attendance/[attendanceId]/page.tsx` | `AdminAttendanceDetailScreen`; sessions, correction history, direct correction dialog | Attendance |
| 13 | `/admin/attendance/reports/monthly` | `attendance/reports/monthly/page.tsx` | `MonthlyAttendanceReport` | Monthly attendance report |
| 14 | `/admin/attendance/reports/working-hours` | `attendance/reports/working-hours/page.tsx` | `WorkingHoursReport` | Monthly attendance report |
| 15 | `/admin/attendance/reports/overtime-late` | `attendance/reports/overtime-late/page.tsx` | `OvertimeLateReport` | Monthly attendance report |
| 16 | `/admin/attendance-corrections` | `attendance-corrections/page.tsx` | Redirect to `/admin/attendance`; review dialog lives there | None on redirect |
| 17 | `/admin/shifts` | `shifts/page.tsx` | `ShiftDirectory` (S), status actions | Shifts |
| 18 | `/admin/shifts/new` | `shifts/new/page.tsx` | `ShiftForm` create | Shifts |
| 19 | `/admin/shifts/[shiftId]` | `shifts/[shiftId]/page.tsx` | `ShiftDetailScreen` (S), lifecycle action | Shifts |
| 20 | `/admin/shifts/[shiftId]/edit` | `shifts/[shiftId]/edit/page.tsx` | `ShiftEditScreen` + `ShiftForm` (S) | Shifts |
| 21 | `/admin/office-locations` | `office-locations/page.tsx` | `OfficeLocationDirectory` (S), status actions | Offices |
| 22 | `/admin/office-locations/new` | `office-locations/new/page.tsx` | `OfficeLocationForm` create | Offices |
| 23 | `/admin/office-locations/[officeLocationId]` | `office-locations/[officeLocationId]/page.tsx` | `OfficeLocationDetailScreen` (S), lifecycle action | Offices |
| 24 | `/admin/office-locations/[officeLocationId]/edit` | `office-locations/[officeLocationId]/edit/page.tsx` | `OfficeLocationEditScreen` + form (S) | Offices |
| 25 | `/admin/work-assignments` | `work-assignments/page.tsx` | `WorkAssignmentDirectory`; employee selector and assignment panel | Assignments, employees, shifts, offices |
| 26 | `/admin/work-assignments/[assignmentId]` | `work-assignments/[assignmentId]/page.tsx` | `WorkAssignmentDetailScreen`; end dialog | Assignments, employees, shifts, offices |
| 27 | `/admin/leaves` | `leaves/page.tsx` | `AdminLeaveDirectory`; allocation dialog, table/cards | Leaves, employees |
| 28 | `/admin/leaves/[leaveId]` | `leaves/[leaveId]/page.tsx` | `AdminLeaveDetailScreen`; approve/reject dialogs | Leaves |
| 29 | `/admin/leave-allocation` | `leave-allocation/page.tsx` | Redirect to `/admin/leaves`; allocation dialog lives there | None on redirect |
| 30 | `/admin/holidays` | `holidays/page.tsx` | `AdminHolidayDirectory`; create/edit/deactivate dialogs | Holidays |
| 31 | `/admin/payroll` | `payroll/page.tsx` | `AdminPayrollDirectory`; generate dialog | Payroll |
| 32 | `/admin/payroll/[payrollId]` | `payroll/[payrollId]/page.tsx` | `AdminPayrollDetailScreen`; adjustments and review/finalize/pay dialogs | Payroll |
| 33 | `/admin/reports` | `reports/page.tsx` | `reports/reports-client.tsx`; CSV/XLSX downloads | Reports |
| 34 | `/admin/bonuses` | `bonuses/page.tsx` | `PagePlaceholder` only | None |
| 35 | `/admin/settings` | `settings/page.tsx` | `PagePlaceholder` only | None |

## Route implementation notes

- Preserve `src/app/(admin)/admin/layout.tsx` and URL shape, but replace `RoleGuard`, `AuthLoading`, `AdminLayout` session reads, and header logout in the later authentication phase. Do not implement that replacement now.
- `src/constants/navigation.ts` defines visible sidebar links for dashboard, employees, departments, attendance and three report children, shifts, offices, assignments, reports, leaves, holidays, payroll, bonuses, settings. Detail/new/edit paths are reached through screens. The two redirect paths are compatibility routes, not sidebar items.
- Admin route files generally contain no fetch logic. Client screens and React Query hooks call feature services. Reports download calls are directly in `reports-client.tsx`. Dashboard queries are orchestrated in `use-admin-dashboard.ts`.
- The source contains `src/features/attendance/components/admin-attendance-correction-screen.tsx` and `src/features/leaves/components/admin-leave-allocation-screen.tsx`, but neither is mounted by the current redirect routes. Preserve the active dialogs and avoid silently promoting these unused screens into new routes.
- Preserve selected filters, URL search parameters, skeletons, retry/empty states, tables, narrow-screen cards, confirmation dialogs, and post-mutation navigation. No UI redesign is authorized.
- The desktop sidebar is visible at `lg` and wider; below `lg`, the legacy `Sheet` menu is the primary navigation. The replacement behavior is awaiting approval. Preserve route reachability when implementing any approved navigation choice.
