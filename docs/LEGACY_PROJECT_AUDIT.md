# Legacy project audit — Phase 0

## Scope and evidence

Inspected the local `client/` checkout of `atharve16/HRMS` at `e667dd8` and the separate `server/` checkout of `atharve16/HRMS-Server` at `8cc3e8d` on 2026-12-01. Both are **read-only reference repositories**. `client/` has existing uncommitted changes (including dashboard, reports, attendance export and tests); this audit describes the working tree where relevant. The sibling `nextjs-security-upgrade/` is another checkout of `atharve16/HRMS` at `7215d34`, not the new project. These documents live only in the parent `attendance/docs/` planning workspace. No legacy repository was edited.

## Existing architecture

- `client/package.json`: Next 16.4.3, React 19.3, TypeScript, Tailwind 4, Radix dialog/dropdown, TanStack Query 5, Axios, React Hook Form, Zod 4, Lucide, Vitest. No Capacitor dependency in this checkout's package manifest; there are PWA files and mobile web navigation. The sibling checkout contains `android/` and should not be used as the new project base without a separate diff.
- `client/src/app/(auth)`, `(admin)`, `(employee)` are separate URL groups under one Next app. `client/src/app/layout.tsx` installs `QueryProvider` and `AuthProvider`. `client/src/app/globals.css` is the web design system.
- `client/src/components/layouts/dashboard-shell.tsx` renders a collapsible sidebar and header. `client/src/constants/navigation.ts` defines both role menus. `client/src/components/layouts/dashboard-header.tsx` imports the PWA install button; `mobile-navigation.tsx` implements mobile web navigation.
- `client/src/features/*` groups presentation, hooks, service calls, DTO types, schemas and display/form utilities by domain. `client/src/services/api-client.ts`, `http-config.ts`, interceptors and `api-contract.ts` provide a single Axios client. `client/next.config.ts` rewrites `/api/v1/:path*` to `INTERNAL_API_URL` or `https://hrms-n1xj.onrender.com`; a public `NEXT_PUBLIC_API_URL` can override the browser base URL. This broad rewrite is **not** a future security boundary.
- `server/pom.xml`: Java 21, Spring Boot 3.5.16, Web, Validation, MongoDB, Security, OAuth2 JOSE, Actuator, springdoc, Apache POI; test dependencies include Spring Test and Testcontainers MongoDB. Business modules are a Spring modular monolith under `server/src/main/java/com/hrms/`.

## Frontend reuse by layer

| Legacy source | Admin web | Employee Expo | Treatment |
|---|---|---|---|
| `client/src/app/(admin)/admin/**`, `src/features/*/components/admin-*`, admin forms/directories, `src/components/ui/*` | Yes | No | Directly reusable in web after auth and shell integration. |
| `client/src/app/(employee)/employee/**`, `src/features/*/components/employee-*`, leave/holiday/payroll/attendance cards, notifications, profile | No | Yes | React Native implementation preserving visual hierarchy and behavior. DOM/Tailwind/Radix/Next imports cannot run directly. |
| `client/src/features/{attendance,auth,dashboard,departments,employees,holidays,leaves,notifications,office-locations,payroll,shifts,work-assignments}/{types,schemas,utils}/**` | Relevant modules | Relevant employee modules | Pure DTOs, Zod rules and formatting/mapping utilities are reusable after removing browser/Next dependencies. Keep admin-only business contracts out of the mobile bundle where possible. |
| `client/src/features/*/hooks/**`, `src/providers/query-provider.tsx` | Yes | Yes | Reuse TanStack Query keys/invalidation and query composition; adapt API client and navigation dependencies, then test in each runtime. |
| `client/src/features/*/services/**`, `src/services/{api-contract,api-error}.ts` | Yes | Yes | Preserve endpoint methods, parameters and response DTOs; replace transport/auth handling with a platform-aware API client and a protected server gateway. |
| `client/src/features/auth/**`, `src/providers/auth-provider.tsx`, `src/services/interceptors/auth-interceptor.ts` | Partly | Partly | Rewrite session handling for the new Next auth API. Reuse validation and error presentation logic after contract changes. |
| `client/src/components/layouts/{employee-layout,mobile-navigation}.tsx`, `src/components/pwa/install-app.tsx`, `src/app/manifest.ts` | No | No | Omit from admin web; create native navigation separately for Expo. |

## Existing contracts and behavior

All current Java JSON successes use `ApiResponse<T> = { success, message, data, timestamp }` (`server/src/main/java/com/hrms/common/responses/ApiResponse.java`, `client/src/services/api-contract.ts`). Errors use `ApiError` and `client/src/services/api-error.ts`. Frontend feature service files are the exact endpoint inventory; see migration maps. Key DTOs: `client/src/features/attendance/types/attendance-types.ts` (GPS, sessions, status, history and corrections), `leaves/types/leave-types.ts` (CL/SL/EL/LWP/CO, requests, balances, allocation), `payroll/types/payroll-types.ts` (salary, payroll status, adjustments and payslips), plus each feature's `types/*-types.ts` and `schemas/*-schemas.ts`. Pagination is generally zero-based with `page`, `limit`; individual sort/filter contracts must be kept from each service and Java controller.

## Existing tests

`client` uses Vitest (`npm run test`, `test:coverage`, `typecheck`). Existing `*.test.ts(x)` files cover auth/session/interceptors, feature services, query keys/invalidation, Zod schemas, form mapping and some UI states across attendance, dashboard, departments, employees, holidays, leaves, notifications, office locations, payroll, shifts and work assignments. `server/src/test/java/com/hrms/` includes authentication security/OTP/refresh tests and business service/Mongo integration tests for employee, attendance, leave, holiday, notification, payroll and reports. Preserve meaningful contract and authorization tests while replacing auth; old auth tests will need replacement, not deletion without equivalent coverage.

## Findings and risks

1. `client/src/app/(admin)/admin/bonuses/page.tsx` and `settings/page.tsx` are placeholders, though bonuses exist as payroll adjustment type `BONUS`; do not invent separate modules. `/admin/attendance-corrections` and `/admin/leave-allocation` are redirects; retain route compatibility or update links intentionally.
2. `/employee/check-in` aliases the attendance screen; `/employee/salary` aliases payroll. Preserve these aliases and deep links in the native navigation plan.
3. Current `client/src/features/attendance/hooks/use-geolocation.ts` uses `navigator.geolocation`; Expo requires a native location adapter for the existing check-in/out behavior. Future geofencing work is out of scope. The Java attendance service already has geofence validation (`server/src/main/java/com/hrms/attendance/service/GeofenceService.java`); do not disable existing business validation as a migration shortcut.
4. `server/src/main/java/com/hrms/notification/service/NotificationEmailService.java` also uses Brevo for holiday and leave decision messages. The final architecture explicitly discontinues these emails while retaining the separate in-app notifications; see `EMAIL_REMOVAL_IMPACT.md`.
5. Existing client-only role guards are UX; Java Spring Security is the current actual authorization boundary. New Next sessions plus a protected Java ingress and verified identity propagation must replace it before Java JWT/role code is removed.
6. No live MongoDB data, deployment configuration, SMTP credentials or production network topology was inspected. Collection names and fields stated in these documents come from checked-in models, not an assumption about production data.

## Proposed new repository structure (Phase 1 proposal only)

```
new-hrms/
  apps/admin-web/       # Next.js admin UI, auth Route Handlers, protected API gateway
  apps/employee-mobile/ # Expo app and native navigation/screens
  services/business-api/ # migrated Java 21 Spring Boot business modules
  packages/contracts/   # platform-neutral DTOs, Zod schemas, pure utilities
  packages/api-client/   # transport-neutral service contracts/query keys
  docs/                  # audit and migration decisions
```

The structure is a proposal, not an implementation or a decision to copy whole legacy trees. Keep auth server secrets and SMTP code in the Next service only; keep client bundles free of MongoDB and gateway credentials.

## Complete component file classification

This table enumerates every non-test TSX file under legacy `client/src/components` and `client/src/features` (162 files). Classification is per target runtime. “Directly reusable” means reusable as web JSX with the integration edits described above; “Requires React Native implementation” means visual/interaction behavior can be reused but the JSX cannot. Shared generic UI is marked for native implementation only where an employee screen uses it; otherwise omit it during actual import selection. Route entry files are inventoried in the two migration maps.

| Exact legacy file | Admin website | Employee Expo |
|---|---|---|
| `client/src/components/charts/attendance-overview.tsx` | Directly reusable | Not required |
| `client/src/components/layouts/admin-layout.tsx` | Directly reusable | Not required |
| `client/src/components/layouts/breadcrumbs.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/layouts/dashboard-brand.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/layouts/dashboard-header.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/layouts/dashboard-shell.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/layouts/dashboard-sidebar.tsx` | Directly reusable | Not required |
| `client/src/components/layouts/employee-layout.tsx` | Not required | Not required |
| `client/src/components/layouts/mobile-navigation.tsx` | Not required | Not required |
| `client/src/components/layouts/page-container.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/layouts/page-header.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/pwa/install-app.tsx` | Not required | Not required |
| `client/src/components/shared/PagePlaceholder.tsx` | Directly reusable | Not required |
| `client/src/components/shared/demo-banner.tsx` | Directly reusable | Not required |
| `client/src/components/shared/stat-card.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/tables/recent-activity-table.tsx` | Directly reusable | Not required |
| `client/src/components/ui/alert-dialog.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/button.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/card.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/dropdown-menu.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/input.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/label.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/progress.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/select.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/sheet.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/skeleton.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/table.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/components/ui/textarea.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/attendance/components/admin-attendance-correction-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/admin-attendance-correction-screen.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/admin-attendance-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/admin-attendance-directory.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/attendance-card.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-correction-dialog.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-correction-request-dialog.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-correction-request-history.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-query-state.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-report-filters.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/attendance-report-shell.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/attendance-report-table.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/attendance-sessions-card.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-status-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/attendance/components/attendance-summary-cards.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/attendance-table.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/employee-attendance-history-panel.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/employee-attendance-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/employee-check-in-widget.tsx` | Not required | Requires React Native implementation |
| `client/src/features/attendance/components/monthly-attendance-report.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/overtime-late-report.tsx` | Directly reusable | Not required |
| `client/src/features/attendance/components/session-status-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/attendance/components/working-hours-report.tsx` | Directly reusable | Not required |
| `client/src/features/auth/components/auth-loading.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/auth/components/auth-shell.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/auth/components/guest-guard.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/auth/components/login-form.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/auth/components/otp-form.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/auth/components/role-guard.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/dashboard/components/admin/admin-attendance-overview.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-department-distribution.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-payroll-overview.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-pending-leaves.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-recent-attendance.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-recent-employees.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-stat-cards.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/admin/admin-upcoming-holidays.tsx` | Directly reusable | Not required |
| `client/src/features/dashboard/components/employee/employee-attendance-hero.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-latest-payroll.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-leave-balances.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-notifications-widget.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-recent-attendance.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-recent-leaves.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-stat-cards.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/employee/employee-upcoming-holidays.tsx` | Not required | Requires React Native implementation |
| `client/src/features/dashboard/components/shared/dashboard-stat-card.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/departments/components/department-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-directory.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-edit-screen.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-form.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-information.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-lifecycle-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-query-state.tsx` | Directly reusable | Not required |
| `client/src/features/departments/components/department-status-badge.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-avatar.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/employees/components/employee-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-directory.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-edit-screen.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-form.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-information.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/employees/components/employee-lifecycle-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-profile-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/employees/components/employee-query-state.tsx` | Directly reusable | Not required |
| `client/src/features/employees/components/employee-status-badge.tsx` | Directly reusable | Not required |
| `client/src/features/holidays/components/admin-holiday-directory.tsx` | Directly reusable | Not required |
| `client/src/features/holidays/components/create-holiday-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/holidays/components/deactivate-holiday-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/holidays/components/edit-holiday-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/holidays/components/employee-holiday-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/holidays/components/holiday-card.tsx` | Not required | Requires React Native implementation |
| `client/src/features/holidays/components/holiday-query-state.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/holidays/components/holiday-status-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/holidays/components/holiday-table.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/admin-leave-allocation-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/admin-leave-allocation-screen.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/admin-leave-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/admin-leave-directory.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/allocate-balance-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/apply-leave-dialog.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/approve-leave-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/cancel-leave-dialog.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/employee-leave-balance-panel.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/employee-leave-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/leave-balance-cards.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/leave-card.tsx` | Not required | Requires React Native implementation |
| `client/src/features/leaves/components/leave-query-state.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/leaves/components/leave-status-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/leaves/components/leave-table.tsx` | Directly reusable | Not required |
| `client/src/features/leaves/components/leave-type-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/leaves/components/monthly-leave-summary.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/leaves/components/reject-leave-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/notifications/components/notification-header-dropdown.tsx` | Reusable after extracting shared logic | Not required |
| `client/src/features/notifications/components/notification-inbox-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/notifications/components/notification-item.tsx` | Not required | Requires React Native implementation |
| `client/src/features/notifications/components/notification-query-state.tsx` | Not required | Requires React Native implementation |
| `client/src/features/office-locations/components/office-location-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-directory.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-edit-screen.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-form.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-information.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-lifecycle-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-query-state.tsx` | Directly reusable | Not required |
| `client/src/features/office-locations/components/office-location-status-badge.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/admin-payroll-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/admin-payroll-directory.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/edit-draft-payroll-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/employee-payroll-detail-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/payroll/components/employee-payroll-screen.tsx` | Not required | Requires React Native implementation |
| `client/src/features/payroll/components/employee-salary-panel.tsx` | Not required | Requires React Native implementation |
| `client/src/features/payroll/components/generate-payroll-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/payroll-card.tsx` | Not required | Requires React Native implementation |
| `client/src/features/payroll/components/payroll-lifecycle-dialog.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/payroll/components/payroll-query-state.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/payroll/components/payroll-status-badge.tsx` | Directly reusable | Requires React Native implementation |
| `client/src/features/payroll/components/payroll-table.tsx` | Directly reusable | Not required |
| `client/src/features/payroll/components/upsert-salary-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-directory.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-edit-screen.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-form.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-information.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-lifecycle-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-query-state.tsx` | Directly reusable | Not required |
| `client/src/features/shifts/components/shift-status-badge.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/create-work-assignment-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/employee-work-assignments-panel.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-card.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-detail-screen.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-directory.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-end-dialog.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-query-state.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-status-badge.tsx` | Directly reusable | Not required |
| `client/src/features/work-assignments/components/work-assignment-table.tsx` | Directly reusable | Not required |

## Exact non-visual frontend migration files

Every non-test TS/TSX file outside component directories under legacy `client/src/features`, `src/providers`, `src/services`, `src/constants` and `src/types` is listed below (144 files). “Select exports” means retain the existing module contract but expose only the role's permitted calls in that target. Pure types/schemas/utilities can usually be copied into shared packages; hooks/services/provider code require runtime adaptation as described in the maps.

| Exact legacy file | Proposed destination |
|---|---|
| `client/src/constants/navigation.ts` | Admin + Expo (separate menus) |
| `client/src/features/attendance/hooks/attendance-mutation-utils.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/hooks/attendance-query-keys.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/hooks/attendance-report-query-keys.ts` | Admin |
| `client/src/features/attendance/hooks/use-attendance-reports.ts` | Admin |
| `client/src/features/attendance/hooks/use-attendance.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/hooks/use-geolocation.ts` | Expo (replace browser adapter) |
| `client/src/features/attendance/schemas/attendance-schemas.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/services/attendance-excel-export.ts` | Admin |
| `client/src/features/attendance/services/attendance-report-service.ts` | Admin |
| `client/src/features/attendance/services/attendance-service.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/types/attendance-report-types.ts` | Admin |
| `client/src/features/attendance/types/attendance-types.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/utils/attendance-display.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/utils/attendance-errors.ts` | Admin + Expo (select exports) |
| `client/src/features/attendance/utils/attendance-report-display.ts` | Admin |
| `client/src/features/auth/lib/auth-error-message.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/lib/auth-routes.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/lib/otp-cooldown.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/lib/user-display.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/schemas/auth-schemas.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/services/auth-service.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/services/refresh-session.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/services/session-store.ts` | Admin + Expo (adapt session) |
| `client/src/features/auth/types/auth.ts` | Admin + Expo (adapt session) |
| `client/src/features/dashboard/hooks/use-admin-dashboard.ts` | Admin |
| `client/src/features/dashboard/hooks/use-employee-dashboard.ts` | Expo |
| `client/src/features/dashboard/types/dashboard-types.ts` | Admin + Expo |
| `client/src/features/dashboard/utils/dashboard-time.ts` | Admin + Expo |
| `client/src/features/departments/hooks/department-mutation-utils.ts` | Admin |
| `client/src/features/departments/hooks/department-query-keys.ts` | Admin |
| `client/src/features/departments/hooks/use-create-department.ts` | Admin |
| `client/src/features/departments/hooks/use-deactivate-department.ts` | Admin |
| `client/src/features/departments/hooks/use-department.ts` | Admin |
| `client/src/features/departments/hooks/use-departments.ts` | Admin |
| `client/src/features/departments/hooks/use-reactivate-department.ts` | Admin |
| `client/src/features/departments/hooks/use-update-department.ts` | Admin |
| `client/src/features/departments/schemas/department-schemas.ts` | Admin |
| `client/src/features/departments/services/department-service.ts` | Admin |
| `client/src/features/departments/types/department-types.ts` | Admin |
| `client/src/features/departments/utils/department-display.ts` | Admin |
| `client/src/features/departments/utils/department-errors.ts` | Admin |
| `client/src/features/departments/utils/department-form-utils.ts` | Admin |
| `client/src/features/departments/utils/directory-state.ts` | Admin |
| `client/src/features/employees/hooks/employee-mutation-utils.ts` | Admin |
| `client/src/features/employees/hooks/employee-query-keys.ts` | Admin + Expo (select exports) |
| `client/src/features/employees/hooks/use-create-employee.ts` | Admin |
| `client/src/features/employees/hooks/use-deactivate-employee.ts` | Admin |
| `client/src/features/employees/hooks/use-employee-references.ts` | Admin |
| `client/src/features/employees/hooks/use-employee.ts` | Admin + Expo (select exports) |
| `client/src/features/employees/hooks/use-employees.ts` | Admin |
| `client/src/features/employees/hooks/use-reactivate-employee.ts` | Admin |
| `client/src/features/employees/hooks/use-update-employee.ts` | Admin |
| `client/src/features/employees/schemas/employee-schemas.ts` | Admin |
| `client/src/features/employees/services/employee-service.ts` | Admin + Expo (select exports) |
| `client/src/features/employees/types/employee-types.ts` | Admin + Expo (select exports) |
| `client/src/features/employees/utils/directory-state.ts` | Admin |
| `client/src/features/employees/utils/employee-display.ts` | Admin + Expo (select exports) |
| `client/src/features/employees/utils/employee-errors.ts` | Admin |
| `client/src/features/employees/utils/employee-form-utils.ts` | Admin |
| `client/src/features/holidays/hooks/holiday-mutation-utils.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/hooks/holiday-query-keys.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/hooks/use-holidays.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/schemas/holiday-schemas.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/services/holiday-service.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/types/holiday-types.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/utils/holiday-display.ts` | Admin + Expo (select exports) |
| `client/src/features/holidays/utils/holiday-errors.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/hooks/leave-mutation-utils.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/hooks/leave-query-keys.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/hooks/use-leaves.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/schemas/leave-schemas.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/services/leave-service.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/types/leave-types.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/utils/leave-display.ts` | Admin + Expo (select exports) |
| `client/src/features/leaves/utils/leave-errors.ts` | Admin + Expo (select exports) |
| `client/src/features/notifications/hooks/notification-mutation-utils.ts` | Expo + admin header if used |
| `client/src/features/notifications/hooks/notification-query-keys.ts` | Expo + admin header if used |
| `client/src/features/notifications/hooks/use-notifications.ts` | Expo + admin header if used |
| `client/src/features/notifications/services/notification-service.ts` | Expo + admin header if used |
| `client/src/features/notifications/types/notification-types.ts` | Expo + admin header if used |
| `client/src/features/notifications/utils/notification-display.ts` | Expo + admin header if used |
| `client/src/features/office-locations/hooks/office-location-mutation-utils.ts` | Admin |
| `client/src/features/office-locations/hooks/office-location-query-keys.ts` | Admin |
| `client/src/features/office-locations/hooks/use-create-office-location.ts` | Admin |
| `client/src/features/office-locations/hooks/use-deactivate-office-location.ts` | Admin |
| `client/src/features/office-locations/hooks/use-office-location-references.ts` | Admin |
| `client/src/features/office-locations/hooks/use-office-location.ts` | Admin |
| `client/src/features/office-locations/hooks/use-office-locations.ts` | Admin |
| `client/src/features/office-locations/hooks/use-reactivate-office-location.ts` | Admin |
| `client/src/features/office-locations/hooks/use-update-office-location.ts` | Admin |
| `client/src/features/office-locations/schemas/office-location-schemas.ts` | Admin |
| `client/src/features/office-locations/services/office-location-service.ts` | Admin |
| `client/src/features/office-locations/types/office-location-types.ts` | Admin |
| `client/src/features/office-locations/utils/directory-state.ts` | Admin |
| `client/src/features/office-locations/utils/geo-utils.ts` | Admin |
| `client/src/features/office-locations/utils/office-location-display.ts` | Admin |
| `client/src/features/office-locations/utils/office-location-errors.ts` | Admin |
| `client/src/features/office-locations/utils/office-location-form-utils.ts` | Admin |
| `client/src/features/payroll/hooks/payroll-mutation-utils.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/hooks/payroll-query-keys.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/hooks/use-payroll.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/schemas/payroll-schemas.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/services/payroll-service.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/types/payroll-types.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/utils/payroll-display.ts` | Admin + Expo (select exports) |
| `client/src/features/payroll/utils/payroll-errors.ts` | Admin + Expo (select exports) |
| `client/src/features/shifts/hooks/shift-mutation-utils.ts` | Admin |
| `client/src/features/shifts/hooks/shift-query-keys.ts` | Admin |
| `client/src/features/shifts/hooks/use-create-shift.ts` | Admin |
| `client/src/features/shifts/hooks/use-deactivate-shift.ts` | Admin |
| `client/src/features/shifts/hooks/use-reactivate-shift.ts` | Admin |
| `client/src/features/shifts/hooks/use-shift-references.ts` | Admin |
| `client/src/features/shifts/hooks/use-shift.ts` | Admin |
| `client/src/features/shifts/hooks/use-shifts.ts` | Admin |
| `client/src/features/shifts/hooks/use-update-shift.ts` | Admin |
| `client/src/features/shifts/schemas/shift-schemas.ts` | Admin |
| `client/src/features/shifts/services/shift-service.ts` | Admin |
| `client/src/features/shifts/types/shift-types.ts` | Admin |
| `client/src/features/shifts/utils/directory-state.ts` | Admin |
| `client/src/features/shifts/utils/shift-display.ts` | Admin |
| `client/src/features/shifts/utils/shift-errors.ts` | Admin |
| `client/src/features/shifts/utils/shift-form-utils.ts` | Admin |
| `client/src/features/shifts/utils/time-utils.ts` | Admin |
| `client/src/features/work-assignments/hooks/use-create-work-assignment.ts` | Admin |
| `client/src/features/work-assignments/hooks/use-employee-work-assignments.ts` | Admin |
| `client/src/features/work-assignments/hooks/use-end-work-assignment.ts` | Admin |
| `client/src/features/work-assignments/hooks/use-work-assignment.ts` | Admin |
| `client/src/features/work-assignments/hooks/work-assignment-mutation-utils.ts` | Admin |
| `client/src/features/work-assignments/hooks/work-assignment-query-keys.ts` | Admin |
| `client/src/features/work-assignments/schemas/work-assignment-schemas.ts` | Admin |
| `client/src/features/work-assignments/services/work-assignment-service.ts` | Admin |
| `client/src/features/work-assignments/types/work-assignment-types.ts` | Admin |
| `client/src/features/work-assignments/utils/work-assignment-display.ts` | Admin |
| `client/src/features/work-assignments/utils/work-assignment-errors.ts` | Admin |
| `client/src/providers/auth-provider.tsx` | Admin + Expo (platform-specific transport) |
| `client/src/providers/query-provider.tsx` | Admin + Expo |
| `client/src/services/api-client.ts` | Admin + Expo (platform-specific transport) |
| `client/src/services/api-contract.ts` | Admin + Expo |
| `client/src/services/api-error.ts` | Admin + Expo |
| `client/src/services/http-config.ts` | Admin + Expo (platform-specific transport) |
| `client/src/services/interceptors/auth-interceptor.ts` | Admin + Expo (platform-specific transport) |
| `client/src/services/interceptors/response-interceptor.ts` | Admin + Expo (platform-specific transport) |
| `client/src/types/navigation.ts` | Admin |
