# Java backend migration plan — final agreed design, no implementation

## Source and platform

Available local source: `server/`, remote `atharve16/HRMS-Server`, commit `8cc3e8d`. `server/pom.xml` specifies Java 21 and Spring Boot 3.5.16. Main sources are `server/src/main/java/com/hrms/`; runtime configuration is `server/src/main/resources/application.yml`, `application-dev.yml`, `application-prod.yml`. The MongoDB deployment/data, production secrets and ingress topology were not inspected. Thus checked-in model/endpoint names below are verified source facts; live index/data compatibility still needs validation before any migration.

## Current identity, email and database model

| Exact source | Current responsibility / migration treatment |
|---|---|
| `config/SecurityConfig.java`, `auth/security/{JwtAuthenticationFilter,JwtService,AuthPrincipal,SecurityErrorWriter}.java`, `config/{JwtConfig,AuthProperties}.java` | Current stateless Spring Security JWT, role checks, CSRF disabled, CORS allowlist. Replace authentication filter/issuance only **after** gateway identity verification and equivalent authorization/actor injection. A trusted actor type may keep `AuthPrincipal` shape even if auth ownership moves. |
| `auth/controller/AuthController.java`, `auth/service/{AuthenticationService,OtpService,OtpEmailService,OtpHashService,OtpRateLimiter,RefreshTokenService,RefreshCookieService,SecureTokenGenerator,TokenHashService,EmailNormalizer,InitialAdminBootstrap}.java` | Existing OTP, JWT, refresh, logout and admin bootstrap. Move auth flow to Next and retire Java endpoints/services at cutover; preserve account provisioning/initial-admin behavior through an explicit replacement. |
| `auth/entity/{User,OtpVerification,RefreshToken}.java`, `auth/repository/{UserRepository,OtpVerificationRepository,RefreshTokenRepository}.java` | `@Document("users")`, `@Document("otp_verifications")`, `@Document("refresh_tokens")`. Next needs read access to user eligibility and durable auth state. Preserve `users` and employee linkage; auth collection changes require explicit design/index migration. |
| `employee/model/Employee.java`, `employee/repository/EmployeeRepository.java` | `@Document("employees")`; `id`, `employeeCode`, `userId`, `email`, `employmentStatus`, department and other profile fields. Repository has `findByUserId`, `findByEmail`. Eligibility must use trusted `users.normalizedEmail`/role/status plus `employees` linkage/status, not email alone. |
| `email/{BrevoConfiguration,BrevoEmailClient,BrevoEmailException,BrevoEmailMessage,BrevoProperties}.java`, `notification/service/NotificationEmailService.java` | Brevo supports both OTP and holiday/leave emails today. Next sends **login OTP only** through Nodemailer SMTP. Remove all Java/Brevo email sending; holiday and leave emails cease, while in-app notification persistence and APIs stay. |
| `audit/service/AuditService.java` and `audit/entity/AuditLog.java` | Records actor identity. Preserve trustworthy user IDs/roles derived from Next's validated session and checked by Java for create/update/review/pay actions. |

`User` fields verified in `auth/entity/User.java`: `email`, unique `normalizedEmail`, `authenticationIdentity`, `role` (`ADMIN`/`EMPLOYEE`), `status`, sparse unique `employeeId`, initial-admin marker and timestamps. `Employee` fields verified in `employee/model/Employee.java`: unique `employeeCode`, `userId`, `email`, `employmentStatus`, names, phone, department, dates, location and audit metadata. `OtpVerification` stores `otpHash`, `normalizedEmail`, expiry, attempts, active/consumed timestamps and resend time with TTL and unique active-email index. `RefreshToken` stores hashed token, family, expiry/session expiry and revocation fields with TTL. These structures are **existing**, not speculative target schema.

## Protected business controller inventory

Every listed controller is currently guarded by `SecurityConfig` and/or `@PreAuthorize`; the replacement must enforce equivalent role and ownership checks. Paths include the actual `/api/v1` prefix.

| Source under `server/src/main/java/com/hrms/` | Endpoint family and role |
|---|---|
| `employee/controller/EmployeeController.java` | `/api/v1/admin/employees` create/list/detail/update/deactivate/reactivate ADMIN; `/api/v1/employees/me` EMPLOYEE. |
| `department/controller/DepartmentController.java` | `/api/v1/admin/departments` CRUD/lifecycle ADMIN. |
| `shift/controller/ShiftController.java` | `/api/v1/admin/shifts` CRUD/lifecycle ADMIN. |
| `office/controller/OfficeLocationController.java` | `/api/v1/admin/office-locations` CRUD/lifecycle ADMIN. |
| `assignment/controller/AssignmentController.java` | `/api/v1/admin/employees/{employeeId}/work-assignments`, `/api/v1/admin/work-assignments/{id}` ADMIN. |
| `attendance/controller/AttendanceController.java` | `/api/v1/attendance/check-in`, `/check-out`, `/me`, `/me/history`, `/me/status` EMPLOYEE. |
| `attendance/controller/AttendanceCorrectionController.java` | `/api/v1/attendance/correction-requests` submit, mine, detail, cancel EMPLOYEE. |
| `attendance/controller/{AdminAttendanceController,AdminAttendanceCorrectionController,AdminAttendanceReportController,AdminEmployeeAttendanceController}.java` | `/api/v1/admin/attendance`, `/correction-requests`, `/reports`, `/api/v1/admin/employees/{employeeId}/attendance` ADMIN. |
| `leave/controller/{LeaveController,EmployeeLeaveAllocationController}.java` | `/api/v1/leaves`, `/api/v1/leaves/me` employee requests/balance/period balance EMPLOYEE. |
| `leave/controller/{AdminLeaveController,AdminEmployeeLeaveBalanceController,AdminLeaveAllocationController}.java` | `/api/v1/admin/leaves`, `/api/v1/admin/employees/{employeeId}/leave-balance`, `/api/v1/admin/leave-allocation` ADMIN. |
| `holiday/controller/{HolidayController,AdminHolidayController}.java` | `/api/v1/holidays` EMPLOYEE; `/api/v1/admin/holidays` ADMIN. |
| `notification/controller/NotificationController.java` | `/api/v1/notifications` employee-only list/unread/read actions; controller has `@PreAuthorize("hasRole('EMPLOYEE')")`, with ownership derived from `AuthPrincipal`. |
| `payroll/controller/{EmployeePayrollController,AdminPayrollController,AdminSalaryController}.java` | `/api/v1/payroll/me` EMPLOYEE; `/api/v1/admin/payroll` and `/api/v1/admin/employees/{employeeId}/salary` ADMIN. |
| `reports/{AdminMonthlyReportController,AdminAttendanceExcelController}.java` | `/api/v1/admin/reports/{type}` CSV and `/api/v1/admin/reports/attendance/excel` XLSX ADMIN. |
| `common/controller/SystemController.java` | `/api/v1/system/health` public health only. Auth routes and Swagger/Actuator health are currently allowlisted by `SecurityConfig`; reassess public documentation exposure in target deployment. |

The exact method/DTO/filter definitions live in these controllers. `client/src/features/*/services/*-service.ts` gives the caller-side contracts; compare both sides with integration tests before altering routes. Preserve `ApiResponse<T>`/`ApiError` JSON and CSV/XLSX content types. Apache POI is used for XLSX reports and remains necessary.

## Business services using current actor

`AuthPrincipal` appears in `assignment/service/AssignmentService.java`, `attendance/service/{AttendanceService,AttendanceCorrectionService,AttendanceScheduleService}.java`, `audit/service/AuditService.java`, `department/service/DepartmentService.java`, `employee/service/EmployeeService.java`, `holiday/service/HolidayService.java`, `leave/service/{LeaveService,LeaveAllocationService}.java`, `notification/service/NotificationService.java`, `office/service/OfficeLocationService.java`, `payroll/service/{PayrollService,SalaryStructureService}.java`, `shift/service/ShiftService.java`, plus their controllers. Uses include `userId()` for employee lookup/ownership, role checks, and created/reviewed/paid/audit actor IDs. Avoid bulk replacing it with a caller-supplied `employeeId`: that would permit cross-employee access. A verified gateway actor can preserve these method signatures while transport-level authentication changes.

## Replacement security boundary and cutover

1. Keep existing Java auth running while building Next OTP/session. Set up Next's least-privilege Mongo user lookup. Preserve existing `users` and `employees` records and account creation/linkage flows; decide how Next sees new/deactivated users consistently.
2. Add the **server-to-server shared-secret boundary** before removing Spring JWT: Next strips client identity headers, validates its session, and forwards `X-HRMS-Internal-Secret`, `X-HRMS-Internal-User-Id` and `X-HRMS-Internal-Application` over HTTPS. Java compares the server-only secret, looks up the current user and employee linkage, and constructs trusted actor context. Next allows only the authenticated application's routes; Java rejects missing/wrong secret and wrong-app routes. Prefer private/restricted Java ingress. The shared secret does not provide request binding or replay protection if exposed; document and mitigate this with TLS, network controls and rotation.
3. Replace `client/next.config.ts` broad `/api/v1/:path*` rewrite with explicit Next route gateway enforcement. Expo and web call only Next public auth/business APIs. Restrict direct Java network access where hosting permits; if the listener remains public, all sensitive API calls still require the verified server secret. Check binary report streaming as well as JSON. Server-to-server errors preserve the existing response contract.
4. Remove Brevo classes/config and all Java email calls, including the already agreed removal of holiday/leave notification email side effects. Preserve `NotificationService`'s in-app notification saves and `NotificationController` read/unread APIs. Remove Java auth controllers and OTP/JWT/refresh services only after Next equivalents and the shared-secret boundary pass tests. Retain actor and audit behavior.
5. Roll out with a cutover/rollback plan for active legacy refresh sessions and frontend clients; stop accepting old Java tokens only after clients are updated. No existing business modules or DB collections are removed as part of Phase 0.

## Blockers and required verification

- Confirm production MongoDB schema/indexes and sample redacted `users`/`employees` linkage, especially inactive/terminated accounts and initial admin. Source models alone do not establish live data correctness.
- Confirm Vercel-to-Mongo and Vercel-to-Java connectivity, Java hosting's private/restricted ingress options, server shared-secret storage/rotation and Next OTP SMTP deployment configuration.
- Verify live `otp_verifications`/`refresh_tokens` indexes and data so Next can reuse them without changing fields or indexes. Any unforeseen database migration requires separate approval.
- Record the agreed behavior change that holiday and leave decision emails stop. `NotificationEmailService` has no replacement in this phase. The `pom.xml` shown has no dedicated Brevo SDK dependency; the client classes and configuration are internal, so removal is primarily those source/config paths.
- Confirm all method-level authorization, filters and endpoint contracts against controller code and integration tests during implementation; do not infer behavior from path names alone.

## Testing strategy

Keep Java service/Mongo integration suites for employee, attendance, leave, holiday, notification, payroll and reports. Add shared-secret verification tests, denial of direct/header-spoofed requests, admin-vs-employee and cross-employee ownership tests for **every controller family**, audit attribution tests, binary export tests, in-app notification tests and Next OTP SMTP tests. Run end-to-end web/Expo auth and business flows before retiring Spring JWT/Brevo. This is a plan; Phase 1 needs explicit approval.
