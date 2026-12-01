# Admin website migration map — final architecture

Source prefix for every path below: `client/`. Classification: **D** directly reusable in Next web, **E** reusable after extracting shared logic or adapting auth/transport, **N** requires React Native implementation (mobile map), **X** not required in admin web. Route `page.tsx` files are web entry points; inspect their imports rather than treating every page as a standalone component.

## Exact route inventory

| URL | Legacy file under `client/src/app/(admin)/admin/` | Class | Notes |
|---|---|---|---|
| `/admin` | `page.tsx` | D | Redirect. |
| `/admin/dashboard` | `dashboard/page.tsx`, `dashboard/dashboard-client.tsx` | D | Client dashboard in current working tree. |
| `/admin/employees` | `employees/page.tsx` | D | Directory. |
| `/admin/employees/new` | `employees/new/page.tsx` | D | Form. |
| `/admin/employees/[employeeId]` | `employees/[employeeId]/page.tsx` | D | Detail. |
| `/admin/employees/[employeeId]/edit` | `employees/[employeeId]/edit/page.tsx` | D | Edit. |
| `/admin/departments`, `/new`, `/[departmentId]`, `/[departmentId]/edit` | `departments/page.tsx`, `departments/new/page.tsx`, `departments/[departmentId]/page.tsx`, `departments/[departmentId]/edit/page.tsx` | D | Full lifecycle. |
| `/admin/attendance`, `/[attendanceId]` | `attendance/page.tsx`, `attendance/[attendanceId]/page.tsx` | D | Directory/detail. |
| `/admin/attendance/reports/monthly`, `/working-hours`, `/overtime-late` | `attendance/reports/{monthly,working-hours,overtime-late}/page.tsx` | D | Report views. |
| `/admin/attendance-corrections` | `attendance-corrections/page.tsx` | D | Redirect to correction view. |
| `/admin/shifts`, `/new`, `/[shiftId]`, `/[shiftId]/edit` | `shifts/page.tsx`, `shifts/new/page.tsx`, `shifts/[shiftId]/page.tsx`, `shifts/[shiftId]/edit/page.tsx` | D | Full lifecycle. |
| `/admin/office-locations`, `/new`, `/[officeLocationId]`, `/[officeLocationId]/edit` | `office-locations/page.tsx`, `office-locations/new/page.tsx`, `office-locations/[officeLocationId]/page.tsx`, `office-locations/[officeLocationId]/edit/page.tsx` | D | Full lifecycle. |
| `/admin/work-assignments`, `/[assignmentId]` | `work-assignments/page.tsx`, `work-assignments/[assignmentId]/page.tsx` | D | Assignment flows. |
| `/admin/leaves`, `/[leaveId]` | `leaves/page.tsx`, `leaves/[leaveId]/page.tsx` | D | Review flows. |
| `/admin/leave-allocation` | `leave-allocation/page.tsx` | D | Redirect. |
| `/admin/holidays` | `holidays/page.tsx` | D | Holiday management. |
| `/admin/payroll`, `/[payrollId]` | `payroll/page.tsx`, `payroll/[payrollId]/page.tsx` | D | Payroll lifecycle. |
| `/admin/reports` | `reports/page.tsx`, `reports/reports-client.tsx` | D | CSV/XLSX downloads, current working tree. |
| `/admin/bonuses`, `/admin/settings` | `bonuses/page.tsx`, `settings/page.tsx` | D | Existing placeholders; preserve appearance, no new feature inferred. |

`client/src/app/(admin)/admin/layout.tsx` currently wraps `RoleGuard`/`AdminLayout`. Replace client-only authority with server-side session checks and endpoint enforcement, retaining the dashboard appearance. `src/app/(auth)/{layout.tsx,login/page.tsx,verify-otp/page.tsx}` are web auth entry points to adapt for **admin only**. The new login calls Next `POST /api/auth/request-otp` and `/verify-otp` with `applicationType:'admin'`; its session is a Secure HttpOnly cookie. `src/app/(auth)/page.tsx` is a redirect entry. `src/app/layout.tsx` and `globals.css` can be carried over with mobile/PWA metadata removed.

## Layout, navigation and components

| Paths under `client/src/` | Class | Action |
|---|---|---|
| `constants/navigation.ts` | E | Extract `adminNavigation`; retain labels/order, including Reports. Drop employee menu from admin bundle. |
| `components/layouts/{admin-layout,dashboard-shell,dashboard-sidebar,dashboard-header,breadcrumbs,dashboard-brand,page-container,page-header}.tsx` | D/E | Keep visual layout; make sidebar permanently present, remove collapse/mobile controls and PWA install action; update auth/header links. |
| `components/ui/{alert-dialog,badge,button,card,dropdown-menu,input,label,progress,select,sheet,skeleton,table,textarea}.tsx` | D | Existing Tailwind/Radix web primitives. `sheet` only if still used by desktop dialogs; remove mobile-nav usage. |
| `components/charts/attendance-overview.tsx`, `components/tables/recent-activity-table.tsx`, `components/shared/{stat-card,demo-banner,PagePlaceholder}.tsx` | D | Preserve where imported; demo banner/placeholder presence is existing behavior. |
| `features/dashboard/components/admin/{admin-attendance-overview,admin-department-distribution,admin-payroll-overview,admin-pending-leaves,admin-recent-attendance,admin-recent-employees,admin-stat-cards,admin-upcoming-holidays}.tsx`, `features/dashboard/components/shared/dashboard-stat-card.tsx` | D | Existing dashboard UI. `features/dashboard/hooks/use-admin-dashboard.ts` is E (data composition). |
| `features/employees/components/{employee-directory,employee-detail-screen,employee-edit-screen,employee-form,employee-information,employee-lifecycle-dialog,employee-status-badge,employee-avatar,employee-query-state}.tsx` | D | Admin employee management. Profile-only screen belongs to Expo. |
| `features/departments/components/*`, `features/shifts/components/*`, `features/office-locations/components/*`, `features/work-assignments/components/*` | D | Admin-only directories, forms, detail/lifecycle, badges and cards. |
| `features/attendance/components/{admin-attendance-correction-dialog,admin-attendance-correction-screen,admin-attendance-detail-screen,admin-attendance-directory,attendance-correction-dialog,attendance-report-filters,attendance-report-shell,attendance-report-table,attendance-summary-cards,attendance-table,monthly-attendance-report,overtime-late-report,working-hours-report,attendance-status-badge,session-status-badge}.tsx` | D | Admin attendance/report/correction UI; verify which shared badges are also needed by native. |
| `features/leaves/components/{admin-leave-directory,admin-leave-detail-screen,admin-leave-allocation-screen,admin-leave-allocation-dialog,approve-leave-dialog,reject-leave-dialog,allocate-balance-dialog,leave-table,leave-status-badge,leave-type-badge,monthly-leave-summary,leave-query-state}.tsx` | D | Admin review/allocation UI. |
| `features/holidays/components/{admin-holiday-directory,create-holiday-dialog,edit-holiday-dialog,deactivate-holiday-dialog,holiday-table,holiday-status-badge,holiday-query-state}.tsx` | D | Admin holiday UI. |
| `features/payroll/components/{admin-payroll-directory,admin-payroll-detail-screen,generate-payroll-dialog,edit-draft-payroll-dialog,payroll-lifecycle-dialog,upsert-salary-dialog,payroll-table,payroll-status-badge,payroll-query-state}.tsx` | D | Admin payroll/salary UI. |
| `features/notifications/components/notification-header-dropdown.tsx` | E | The current admin header renders its disabled notification button, while employee notification queries are employee-only. Preserve the admin appearance without carrying employee inbox logic into the admin app. |

All `components/*.test.tsx` stay test assets, not runtime UI. Component paths above are exact source names; wildcard groups mean every file in that directory is included, including query-state and badge components. The per-file classification table in the employee map covers native treatment.

## Logic and API migration

Carry `features/{employees,departments,attendance,holidays,leaves,payroll,shifts,office-locations,work-assignments,notifications,dashboard}/{types,schemas,utils,hooks,services}/**` as relevant. Pure DTOs, Zod schemas, display/form mappers and query keys can be shared (E); browser-specific service transport and `next/navigation` calls must be adapted. Admin service contracts in exact source files:

| Source | Current endpoint families under `/api/v1` |
|---|---|
| `features/employees/services/employee-service.ts` | `/admin/employees` CRUD/lifecycle. |
| `features/departments/services/department-service.ts` | `/admin/departments` CRUD/lifecycle. |
| `features/attendance/services/{attendance-service,attendance-report-service}.ts` | `/admin/attendance`, `/summary`, `/{id}/correction`, `/correction-requests`, `/reports/monthly`, `/admin/employees/{id}/attendance`. |
| `features/attendance/services/attendance-excel-export.ts` | Client XLSX download; inspect binary handling in new gateway. |
| `features/shifts/services/shift-service.ts`, `office-locations/services/office-location-service.ts`, `work-assignments/services/work-assignment-service.ts` | `/admin/shifts`, `/admin/office-locations`, `/admin/employees/{id}/work-assignments`, `/admin/work-assignments/{id}`. |
| `features/leaves/services/leave-service.ts` | `/admin/leaves`, `/admin/employees/{id}/leave-balance`, `/admin/leave-allocation/*`. |
| `features/holidays/services/holiday-service.ts` | `/admin/holidays`. |
| `features/payroll/services/payroll-service.ts` | `/admin/employees/{id}/salary`, `/admin/payroll/*`. |
| `app/(admin)/admin/reports/reports-client.tsx` | `/admin/reports/{type}` CSV and `/admin/reports/attendance/excel` XLSX from Java. |

## Exclude from admin website

`client/src/app/(employee)/**`; `src/components/layouts/{employee-layout,mobile-navigation}.tsx`; `src/constants/navigation.ts` employee menu; `src/features/dashboard/components/employee/**`; `src/features/{attendance,holidays,leaves,payroll,notifications,employees}/components/employee-*` and employee-only cards/dialogs; `src/components/pwa/install-app.tsx`; `src/app/manifest.ts`; mobile web metadata and install assets in `src/app/layout.tsx`/`public/icons` where no longer used. `client/package.json` has no Capacitor dependency, but `nextjs-security-upgrade/android/**` and any Capacitor configuration there are excluded from the new web. Preserve shared utilities needed by admin even when a component is excluded.

## Admin web checks

Test route authorization server-side, permanent sidebar at desktop widths, unchanged dashboard/content visual baselines, forms and report downloads. The new Next `/api/v1/[...path]` gateway must accept the admin cookie only for admin method/path allowlist entries, strip client identity headers, and send the server-only shared secret plus user ID/application headers to Java. No secret reaches browser code and no direct browser path to Java is allowed. Verify wrong-app and header-spoofing denial, and confirm placeholders and redirect aliases still behave as currently shipped. Keep existing UI/workflows; do not add mobile navigation, Capacitor or Android packages.
