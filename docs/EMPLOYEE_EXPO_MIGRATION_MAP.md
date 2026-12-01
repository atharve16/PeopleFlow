# Employee Expo migration map — final architecture

Source prefix: `client/`. **N** means a React Native view must be implemented; **E** means extract/adapt portable logic; **X** means exclude. Web JSX is **not** directly reusable in React Native: these components use `div`, `form`, DOM events, Tailwind web classes, Radix, Lucide React, `next/link` or `next/navigation`. Preserve visual order, wording, state handling and API behavior while translating to native primitives. No sidebar or admin login.

## Exact employee routes and native destinations

| Legacy URL and `client/src/app/(employee)/employee/` file | Native destination | Class |
|---|---|---|
| `/employee` → `page.tsx` | Initial dashboard redirect | E |
| `/employee/dashboard` → `dashboard/page.tsx` | Dashboard | N |
| `/employee/attendance` → `attendance/page.tsx` | Attendance | N |
| `/employee/check-in` → `check-in/page.tsx` | Attendance/check-in alias | N |
| `/employee/leaves` → `leaves/page.tsx` | Leaves | N |
| `/employee/holidays` → `holidays/page.tsx` | Holidays | N |
| `/employee/salary` → `salary/page.tsx` | Salary/payslips alias | N |
| `/employee/payroll` → `payroll/page.tsx` | Payroll list | N |
| `/employee/payroll/[payrollId]` → `payroll/[payrollId]/page.tsx` | Payslip detail | N |
| `/employee/profile` → `profile/page.tsx` | Profile | N |
| `/employee/notifications` → `notifications/page.tsx` | Notifications | N |

`client/src/app/(employee)/employee/layout.tsx`, `src/components/layouts/employee-layout.tsx`, `dashboard-shell.tsx`, `mobile-navigation.tsx` are **X** for native code; implement an employee-only native navigator. `client/src/constants/navigation.ts` employee labels and destinations are **E** as a navigation specification. Auth `client/src/app/(auth)/{login,verify-otp}/page.tsx` and `features/auth/components/{login-form,otp-form,auth-shell}.tsx` are **N**; use the same Next auth endpoints with `applicationType: employee`.

## Screen and component inventory

| Legacy paths under `client/src/` | Class | Native migration |
|---|---|---|
| `features/dashboard/components/employee/{employee-attendance-hero,employee-stat-cards,employee-leave-balances,employee-latest-payroll,employee-recent-attendance,employee-recent-leaves,employee-upcoming-holidays,employee-notifications-widget}.tsx` | N | Recreate the existing card order and actions from `app/(employee)/employee/dashboard/page.tsx`; `features/dashboard/hooks/use-employee-dashboard.ts` is E. |
| `features/dashboard/components/shared/dashboard-stat-card.tsx`, `components/shared/stat-card.tsx` | N | Native card styling; data calculations E. |
| `features/attendance/components/{employee-attendance-screen,employee-attendance-history-panel,employee-check-in-widget,attendance-card,attendance-sessions-card,attendance-correction-request-dialog,attendance-correction-request-history,attendance-status-badge,session-status-badge,attendance-query-state}.tsx` | N | Attendance, GPS punches, history, correction request UI and statuses. `attendance-correction-dialog.tsx` appears admin oriented; check imports before copying. |
| `features/leaves/components/{employee-leave-screen,employee-leave-balance-panel,apply-leave-dialog,cancel-leave-dialog,leave-card,leave-balance-cards,leave-status-badge,leave-type-badge,leave-query-state}.tsx` | N | Native form/modal, balance and request views. Keep existing validation and cancellation rules. |
| `features/holidays/components/{employee-holiday-screen,holiday-card,holiday-status-badge,holiday-query-state}.tsx` | N | Native holiday list/cards. |
| `features/payroll/components/{employee-salary-panel,employee-payroll-screen,employee-payroll-detail-screen,payroll-card,payroll-status-badge,payroll-query-state}.tsx` | N | Salary and payslip views. Preserve finalization visibility rules from API. |
| `features/employees/components/{employee-profile-screen,employee-avatar,employee-information}.tsx` | N | Read-only profile; admin edit form is X. |
| `features/notifications/components/{notification-inbox-screen,notification-item,notification-query-state}.tsx` | N | Native inbox/read actions; header dropdown is X unless the native design needs its equivalent. |
| `components/layouts/{page-container,page-header}.tsx`, `components/ui/{alert-dialog,badge,button,card,dropdown-menu,input,label,progress,select,sheet,skeleton,table,textarea}.tsx` | N or X | Translate only controls actually used by employee screens. Web table/sheet/dropdown markup has no direct RN equivalent. |
| `features/auth/components/{auth-loading,guest-guard,role-guard}.tsx`, `providers/auth-provider.tsx` | E/N | Reuse state concepts; native navigation guards and secure credential storage are new. |

No admin feature component or `src/app/(admin)/**` is part of the Expo runtime. For any component used in both roles, preserve its data model and interaction semantics while implementing a native presentation and retaining the web version for admin.

## Portable forms, schemas, hooks and business logic

| Legacy source | Class | Details |
|---|---|---|
| `features/auth/schemas/auth-schemas.ts`, `features/auth/lib/{otp-cooldown,auth-error-message,user-display}.ts` | E | Add application type to request/verify schema. Replace web redirect logic in `auth-routes.ts` with native destinations. |
| `features/attendance/{types/attendance-types.ts,schemas/attendance-schemas.ts,utils/attendance-display.ts,utils/attendance-errors.ts,hooks/{attendance-query-keys,attendance-mutation-utils,use-attendance}.ts,services/attendance-service.ts}` | E | Reuse GPS request shape, status, correction validation, query invalidation and endpoint contracts. `hooks/use-geolocation.ts` is browser-only; use an Expo native location adapter after checking permission/error behavior. |
| `features/leaves/{types/leave-types.ts,schemas/leave-schemas.ts,utils/{leave-display,leave-errors}.ts,hooks/{leave-query-keys,leave-mutation-utils,use-leaves}.ts,services/leave-service.ts}` | E | Share request/balance types and Zod validation; bind form to native inputs and date selection. |
| `features/holidays/{types/holiday-types.ts,schemas/holiday-schemas.ts,utils/{holiday-display,holiday-errors}.ts,hooks/{holiday-query-keys,holiday-mutation-utils,use-holidays}.ts,services/holiday-service.ts}` | E | Employee `/holidays` and `/holidays/upcoming` only. |
| `features/payroll/{types/payroll-types.ts,schemas/payroll-schemas.ts,utils/{payroll-display,payroll-errors}.ts,hooks/{payroll-query-keys,payroll-mutation-utils,use-payroll}.ts,services/payroll-service.ts}` | E | Employee `/payroll/me` and `/payroll/me/{id}` only; admin salary mutations excluded from mobile API exports. |
| `features/employees/{types/employee-types.ts,utils/employee-display.ts,hooks/use-employee.ts,services/employee-service.ts}` | E | `/employees/me` read-only profile contract; admin employee form/schema not needed in mobile. |
| `features/notifications/{types/notification-types.ts,utils/notification-display.ts,hooks/{notification-query-keys,notification-mutation-utils,use-notifications}.ts,services/notification-service.ts}` | E | List, unread count, mark read, mark all read. |
| `features/dashboard/{types/dashboard-types.ts,utils/dashboard-time.ts,hooks/use-employee-dashboard.ts}` | E | Query composition. Watch browser-only date/window assumptions. |
| `services/{api-contract,api-error}.ts`, `features/*/services/*` | E | Preserve API envelope and error codes; change base URL, auth/session transport and gateway access. |

Existing React Hook Form and Zod rules may be reused where input components are adapted. `@tanstack/react-query` query hooks are portable React code if free of Next imports; use a native `QueryClientProvider`, preserve cache keys and clear sensitive cache on logout. All server route `page.tsx` metadata/redirect APIs and `next/navigation` calls become native navigator configuration. The dashboard page itself is explicitly `"use client"`; other page wrappers can be Server Components rendering client screens, so port the imported screen and hook behavior, not Next metadata or server rendering mechanics.

## Current employee API contracts

All paths below are relative to `/api/v1` and currently use the Java `{success,message,data,timestamp}` envelope; exact request/response types are in the source files above.

| Feature | Current calls |
|---|---|
| Profile | `GET /employees/me` |
| Attendance | `POST /attendance/check-in`, `POST /attendance/check-out` with `{latitude,longitude,accuracyMeters}`; `GET /attendance/me?date=YYYY-MM-DD`, `/attendance/me/history`, `/attendance/me/status`; correction requests `POST /attendance/correction-requests`, `GET /attendance/correction-requests/my`, `POST /attendance/correction-requests/{id}/cancel`. |
| Leave | `POST /leaves`, `GET /leaves/me`, `/leaves/me/balance`, `/leaves/me/period-balance?month=...`, `POST /leaves/{id}/cancel`. |
| Holiday | `GET /holidays`, `GET /holidays/upcoming`. |
| Salary | `GET /payroll/me`, `GET /payroll/me/{id}`. |
| Notifications | `GET /notifications`, `GET /notifications/unread-count`, read mutation at `/notifications/{id}/read`, and `/notifications/read-all` (HTTP verbs in `notification-service.ts`). |

Native requests go to the public Next gateway, which validates the **employee** session and permits only employee method/path entries. The app calls the same Next `/api/auth/request-otp`, `/verify-otp`, `/refresh`, `/logout` and `/me` endpoints as the website with `applicationType:'employee'`; Next issues an employee-scoped access credential and rotating refresh credential. Next removes client identity headers, derives the user ID/application from its validated session, and uses a server-only shared secret plus those trusted headers for the Java call. Neither a Mongo credential nor that shared secret belongs in Expo. A mobile refresh token belongs in the platform secure store, with rotation and revocation server-side. Web cookies and browser-only `withCredentials` behavior do not provide Expo session persistence.

## Exclusions, risks and checks

Exclude `src/app/(admin)/**`, admin-only feature forms/directories, `src/components/layouts/{admin-layout,dashboard-sidebar}.tsx`, PWA install/manifest and all Capacitor/Android artifacts. Native attendance needs location permission, GPS accuracy and failure handling compatible with current Java `GpsRequest`; geofencing **improvements** are a later phase, while existing Java attendance and geofence validation remain active. Preserve in-app notification list/read/unread API behavior; mobile delivery or push is a separate app-side task and no business notification email migration is planned. Test native navigation/deep links, same auth API application isolation, OTP flow, offline/401 restoration, location permission denial, punches, leave submission/cancellation, holiday list, salary visibility, profile ownership and notification read state on real iOS/Android devices or emulators.
