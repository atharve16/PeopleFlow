# Admin API dependency map

Read-only source audit of legacy frontend `../client/src` (2026-12-01), compared with clean legacy Java source `../server` at `8cc3e8da8965eeca3d67fc1c652c22bad8e74548`. Paths in this document are the **business paths passed to `apiClient`**; legacy `src/services/http-config.ts` supplies the `/api/v1` base and `next.config.ts` rewrites it. Retain the Java business method/path/body contracts when adding the future Next gateway. No live backend was queried. All JSON service methods unwrap `ApiResponse<T>` (`{success,message,data,timestamp}`); errors use `ApiErrorData` (`code,path,details`). Types below are declared in the named feature `types/*-types.ts` files. Dynamic `:id` segments are URL path values, not query parameters. “Load” includes refetch/filter changes; “action” means form or dialog submission.

## Route-to-request inventory

| Admin page(s) | Load/filter requests | Action requests |
| --- | --- | --- |
| `/admin/dashboard` | `GET /admin/employees` (active count, recent, department counts), `GET /admin/attendance/summary`, `GET /admin/attendance`, `GET /admin/leaves`, `GET /admin/holidays`, `GET /admin/payroll` (statuses and recent), `GET /admin/departments` | Refresh repeats loads; links navigate. |
| `/admin/employees` | `GET /admin/employees`; `GET /admin/departments` for filter options | Directory navigation; lifecycle action via detail screen. |
| `/admin/employees/new` | `GET /admin/departments`, `GET /admin/employees` (active manager options) | `POST /admin/employees`. |
| `/admin/employees/[employeeId]` | `GET /admin/employees/:employeeId`, `GET /admin/departments/:departmentId`, `GET /admin/employees/:managerId`, `GET /admin/employees/:employeeId/work-assignments`, `GET /admin/shifts`, `GET /admin/office-locations`, `GET /admin/employees/:employeeId/attendance`, `GET /admin/employees/:employeeId/leave-balance`, `GET /admin/employees/:employeeId/salary`, `GET /admin/employees/:employeeId/salary/history` (panel queries when mounted) | `PATCH /admin/employees/:employeeId/deactivate` or `/reactivate`; `POST /admin/employees/:employeeId/work-assignments`, `PATCH /admin/work-assignments/:assignmentId/end`, `PUT /admin/employees/:employeeId/leave-balance`, `PUT /admin/employees/:employeeId/salary`. |
| `/admin/employees/[employeeId]/edit` | `GET /admin/employees/:employeeId`, `GET /admin/departments`, `GET /admin/employees` manager options | `PATCH /admin/employees/:employeeId`. |
| `/admin/departments` | `GET /admin/departments`, `GET /admin/employees` for manager names | Directory navigation; lifecycle dialog is on detail. |
| `/admin/departments/new` | `GET /admin/employees` manager options | `POST /admin/departments`. |
| `/admin/departments/[departmentId]` | `GET /admin/departments/:departmentId`, optional `GET /admin/employees/:managerId` | `PATCH /admin/departments/:departmentId/deactivate` or `/reactivate`. |
| `/admin/departments/[departmentId]/edit` | `GET /admin/departments/:departmentId`, `GET /admin/employees` manager options | `PATCH /admin/departments/:departmentId`. |
| `/admin/attendance` | `GET /admin/attendance`, `GET /admin/attendance/summary`, `GET /admin/departments`, `GET /admin/office-locations`, `GET /admin/shifts`; review dialog adds `GET /admin/attendance/correction-requests`, `GET /admin/employees`, `GET /admin/departments` | Dialog `POST /admin/attendance/correction-requests/:id/approve` or `/reject`. |
| `/admin/attendance/[attendanceId]` | `GET /admin/attendance/:attendanceId` | Direct correction dialog `PATCH /admin/attendance/:attendanceId/correction`. |
| Three `/admin/attendance/reports/{monthly,working-hours,overtime-late}` pages | `GET /admin/attendance/reports/monthly`, `GET /admin/departments` options | None. All three project the same report payload differently. |
| `/admin/shifts` | `GET /admin/shifts` | Directory navigation; lifecycle dialog is on detail. |
| `/admin/shifts/new` | None | `POST /admin/shifts`. |
| `/admin/shifts/[shiftId]` | `GET /admin/shifts/:shiftId` | Lifecycle dialog `PATCH /admin/shifts/:shiftId/deactivate` or `/reactivate`. |
| `/admin/shifts/[shiftId]/edit` | `GET /admin/shifts/:shiftId` | `PATCH /admin/shifts/:shiftId`. |
| `/admin/office-locations` | `GET /admin/office-locations` | Directory navigation; lifecycle dialog is on detail. |
| `/admin/office-locations/new` | None | `POST /admin/office-locations`. |
| `/admin/office-locations/[officeLocationId]` | `GET /admin/office-locations/:id` | Lifecycle dialog `PATCH /admin/office-locations/:id/deactivate` or `/reactivate`. |
| `/admin/office-locations/[officeLocationId]/edit` | `GET /admin/office-locations/:id` | `PATCH /admin/office-locations/:id`. |
| `/admin/work-assignments` | `GET /admin/employees` active options; after selection `GET /admin/employees/:employeeId/work-assignments`, `GET /admin/shifts`, `GET /admin/office-locations` | `POST /admin/employees/:employeeId/work-assignments`; `PATCH /admin/work-assignments/:assignmentId/end`. |
| `/admin/work-assignments/[assignmentId]` | `GET /admin/work-assignments/:assignmentId`, then `GET /admin/employees/:employeeId`, `GET /admin/shifts/:shiftId`, `GET /admin/office-locations/:officeLocationId` | `PATCH /admin/work-assignments/:assignmentId/end`. |
| `/admin/leaves` | `GET /admin/leaves`; allocation dialog adds `GET /admin/employees`, `GET /admin/leave-allocation/dashboard`, `GET /admin/leave-allocation/employees/:employeeId/balances`, `GET /admin/leave-allocation/employees/:employeeId/history` | Dialog `POST /admin/leave-allocation/employees/:employeeId/allocations`, `PUT /admin/leave-allocation/policies/company` or `PUT /admin/leave-allocation/employees/:employeeId/policies`. |
| `/admin/leaves/[leaveId]` | `GET /admin/leaves/:leaveId` | `PATCH /admin/leaves/:leaveId/approve` or `/reject`. |
| `/admin/holidays` | `GET /admin/holidays` | `POST /admin/holidays`; `PATCH /admin/holidays/:holidayId`; `PATCH /admin/holidays/:holidayId/deactivate`. |
| `/admin/payroll` | `GET /admin/payroll` | `POST /admin/payroll/generate`. |
| `/admin/payroll/[payrollId]` | `GET /admin/payroll/:payrollId` | `PATCH /admin/payroll/:payrollId` (draft adjustments), `PATCH /review`, `/finalize`, `/pay`. |
| `/admin/reports` | None until download | `GET /admin/reports/attendance/excel` or `GET /admin/reports/:type` for CSV; both return `Blob`. |
| `/admin`, `/admin/attendance-corrections`, `/admin/leave-allocation`, `/admin/bonuses`, `/admin/settings` | None in these route files | Redirects/placeholders; actual correction/allocation actions are on attendance/leaves. |

## Exact service contracts and query parameters

Source paths: `src/features/{employees,departments,shifts,office-locations,work-assignments,attendance,leaves,holidays,payroll}/services/*-service.ts`, `src/features/attendance/services/{attendance-report-service,attendance-excel-export}.ts`, `src/app/(admin)/admin/reports/reports-client.tsx`. All listed JSON responses are `ApiResponse<type>` at transport level and return `data` from the service.

| Method and path | Query type / request body | Unwrapped response type |
| --- | --- | --- |
| `GET /admin/employees` | `EmployeeListParams`: required `page,limit`; optional `search,employmentStatus,employmentType,departmentId,designation,sortBy,sortDirection` | `EmployeePage` (`content: Employee[]`, pagination) |
| `GET /admin/employees/:employeeId` | None | `Employee` |
| `POST /admin/employees` | `CreateEmployeeRequest` | `Employee` |
| `PATCH /admin/employees/:employeeId` | `UpdateEmployeeRequest` | `Employee` |
| `PATCH /admin/employees/:employeeId/{deactivate,reactivate}` | No body | `Employee` |
| `GET /admin/departments` | `DepartmentListParams`: required `page,limit`; optional `search,status,sortBy,sortDirection` | `DepartmentPage` |
| `GET /admin/departments/:departmentId` | None | `Department` |
| `POST /admin/departments` / `PATCH /admin/departments/:departmentId` | `CreateDepartmentRequest` / `UpdateDepartmentRequest` | `Department` |
| `PATCH /admin/departments/:departmentId/{deactivate,reactivate}` | No body | `Department` |
| `GET /admin/shifts` | `ShiftListParams`: required `page,limit`; optional `search,status,sortBy,sortDirection` | `ShiftPage` |
| `GET /admin/shifts/:shiftId` | None | `Shift` |
| `POST /admin/shifts` / `PATCH /admin/shifts/:shiftId` | `CreateShiftRequest` / `UpdateShiftRequest` | `Shift` |
| `PATCH /admin/shifts/:shiftId/{deactivate,reactivate}` | No body | `Shift` |
| `GET /admin/office-locations` | `OfficeLocationListParams`: required `page,limit`; optional `search,status,sortBy,sortDirection` | `OfficeLocationPage` |
| `GET /admin/office-locations/:id` | None | `OfficeLocation` |
| `POST /admin/office-locations` / `PATCH /admin/office-locations/:id` | `CreateOfficeLocationRequest` / `UpdateOfficeLocationRequest` (includes `coordinates`, radius, GPS accuracy fields) | `OfficeLocation` |
| `PATCH /admin/office-locations/:id/{deactivate,reactivate}` | No body | `OfficeLocation` |
| `GET /admin/employees/:employeeId/work-assignments` | None | `WorkAssignment[]` |
| `POST /admin/employees/:employeeId/work-assignments` | `CreateAssignmentRequest` | `WorkAssignment` |
| `GET /admin/work-assignments/:assignmentId` | None | `WorkAssignment` |
| `PATCH /admin/work-assignments/:assignmentId/end` | `EndAssignmentRequest` | `WorkAssignment` |
| `GET /admin/attendance` | `AdminAttendanceParams`: optional `employeeId,employeeCode,departmentId,officeLocationId,shiftId,status,fromDate,toDate,page,limit,sortBy,sortDirection` | `AttendancePageResponse` |
| `GET /admin/attendance/summary` | `AttendanceSummaryParams`: optional `employeeId,employeeCode,departmentId,officeLocationId,shiftId,status,fromDate,toDate` | `AttendanceSummaryResponse` |
| `GET /admin/attendance/:attendanceId` | None | `AttendanceResponse` |
| `PATCH /admin/attendance/:attendanceId/correction` | `AttendanceCorrectionRequest` | `AttendanceResponse` |
| `GET /admin/employees/:employeeId/attendance` | `AttendanceHistoryParams`: optional `fromDate,toDate,page,limit,sortBy,sortDirection` | `AttendancePageResponse` |
| `GET /admin/attendance/correction-requests` | Optional `employeeId,departmentId,fromDate,toDate,status,page,limit` | Frontend declares `AttendanceCorrectionPageResponse`; Java returns Spring `Page<AttendanceCorrectionResponse>` directly—see mismatch below. |
| `POST /admin/attendance/correction-requests/:id/{approve,reject}` | `ReviewAttendanceCorrectionRequest` (`response?`) or `{}` | `AttendanceCorrectionResponse` |
| `GET /admin/attendance/reports/monthly` | `AttendanceMonthlyReportParams`: `month` (`YYYY-MM`), optional `departmentId,employeeCode` | `AttendanceMonthlyReport` (`dates`, `employees`, `summary`) |
| `GET /admin/leaves` | `LeaveSearchParams`: optional `employeeId,employeeCode,status,leaveType,fromDate,toDate,page,limit,sortBy,sortDirection` | `LeaveRequestPageResponse` |
| `GET /admin/leaves/:leaveId` | None | `LeaveRequestResponse` |
| `PATCH /admin/leaves/:leaveId/approve` | No body | `LeaveRequestResponse` |
| `PATCH /admin/leaves/:leaveId/reject` | `RejectLeaveRequest` (`remarks`) | `LeaveRequestResponse` |
| `GET /admin/employees/:employeeId/leave-balance` | Optional `year` | `LeaveBalanceResponse[]` |
| `PUT /admin/employees/:employeeId/leave-balance` | `AllocateLeaveBalanceRequest` | `LeaveBalanceResponse` |
| `GET /admin/leave-allocation/dashboard` | `month` (`YYYY-MM`) | `LeaveDashboardResponse` |
| `GET /admin/leave-allocation/employees/:employeeId/balances` | `month` | `LeavePeriodBalanceResponse[]` |
| `GET /admin/leave-allocation/employees/:employeeId/history` | `month` | `LeaveLedgerEntryResponse[]` |
| `POST /admin/leave-allocation/employees/:employeeId/allocations` | `LeaveAllocationRequest` | `LeavePeriodBalanceResponse` |
| `PUT /admin/leave-allocation/policies/company` / `PUT /admin/leave-allocation/employees/:employeeId/policies` | `LeavePolicyRequest` | `LeavePolicyResponse` |
| `GET /admin/holidays` | `HolidaySearchParams`: optional `year,fromDate,toDate,active,page,limit,sortDirection` | `HolidayPageResponse` |
| `POST /admin/holidays` / `PATCH /admin/holidays/:holidayId` | `CreateHolidayRequest` / `UpdateHolidayRequest` | `AdminHolidayResponse` |
| `PATCH /admin/holidays/:holidayId/deactivate` | No body | `AdminHolidayResponse` |
| `GET /admin/payroll` | `AdminPayrollParams`: optional `month,year,employeeId,employeeCode,departmentId,status,page,limit,sortDirection` | `PayrollPageResponse` (`items: PayrollResponse[]`, pagination) |
| `GET /admin/payroll/:payrollId` | None | `PayrollResponse` |
| `POST /admin/payroll/generate` | `GeneratePayrollRequest` (`month,year`) | `PayrollGenerationSummary` |
| `PATCH /admin/payroll/:payrollId` | `UpdateDraftPayrollRequest` (`earnings?,deductions?`) | `PayrollResponse` |
| `PATCH /admin/payroll/:payrollId/{review,finalize,pay}` | No body | `PayrollResponse` |
| `GET /admin/employees/:employeeId/salary` | None | `SalaryStructureResponse` |
| `GET /admin/employees/:employeeId/salary/history` | None | `SalaryStructureResponse[]` |
| `PUT /admin/employees/:employeeId/salary` | `UpsertSalaryRequest` (`monthlyFixedSalary,effectiveFrom`) | `SalaryStructureResponse` |
| `GET /admin/reports/attendance/excel` | `month,year` integers; `Accept: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, `responseType: blob` | `Blob` (XLSX) |
| `GET /admin/reports/:type` | `type` in `attendance`, `leave`, `payroll`, `employee_summary`, `complete_monthly_report`; `month,year` integers; `responseType: blob` | `Blob` (CSV in current UI) |

`GET /admin/holidays/:holidayId` exists in `holiday-service.ts` and returns `AdminHolidayResponse`, but no current admin route calls it. Likewise `listEmployeeHolidays`, `getMyEmployeeProfile`, employee attendance/leave/payroll methods in mixed service files are outside the admin application. Do not fabricate admin screens to use them.

## Java source comparison

- **Confirmed in checked-in source:** the Java admin controllers expose the method/path/query names listed above; `com.hrms.common.responses.ApiResponse` and `ApiError` have the frontend's declared envelope/error fields. Custom employee, department, shift, office, attendance, leave, and holiday page DTOs use `content,page,limit,totalElements,totalPages,first,last`; payroll uses `items,page,limit,totalItems,totalPages,hasNext,hasPrevious`. The five CSV type names in `MonthlyCsvReportService.Type` match the report cards. CSV and XLSX controllers return bytes with their corresponding MIME types and attachment headers, outside the JSON envelope.
- **Confirmed mismatch:** `AdminAttendanceCorrectionController.list` declares `ApiResponse<org.springframework.data.domain.Page<AttendanceCorrectionResponse>>`, while `src/features/attendance/types/attendance-types.ts` declares a custom `AttendanceCorrectionPageResponse` with `page` and `limit`. The current dialog reads only `content`, so this declaration has not established a user-visible failure. Capture the actual serialized Page shape in a later contract test before deciding whether to correct the frontend type or adapt at the gateway.
- **Unverified at the wire:** Jackson serialization of nullable Java fields, `LocalDate`, `Instant`, `BigDecimal`, and `Set<DayOfWeek>` against the frontend's string/number/array declarations; binary file contents; and any deployed version's behavior. Several Java nullable fields are typed as optional but not nullable in TypeScript. Do not claim production compatibility from source alone. See `ADMIN_MIGRATION_DECISIONS_REQUIRED.md` for the precise decision and test boundary.

## Current page query details

- Dashboard (`use-admin-dashboard.ts`): active employees `{employmentStatus:ACTIVE,page:0,limit:1}`; today summary `{fromDate:today,toDate:today}`; approved leave today `{status:APPROVED,fromDate:today,toDate:today,page:0,limit:1}`; pending leave `{status:PENDING,page:0,limit:5,sortBy:createdAt,sortDirection:desc}`; holidays `{active:true,fromDate:today,page:0,limit:5,sortDirection:asc}`; payroll separately for `DRAFT`,`REVIEWED`,`FINALIZED`,`PAID` with `{page:0,limit:1}` and recent `{page:0,limit:5,sortDirection:desc}`; attendance `{page:0,limit:5,sortBy:workDate,sortDirection:desc}`; recent employees `{page:0,limit:5,sortBy:createdAt,sortDirection:desc}`; departments `{status:ACTIVE,page:0,limit:20}` then one active employee count query per department.
- Attendance directory (`admin-attendance-directory.tsx`): list uses `employeeCode,departmentId,officeLocationId,shiftId,status,fromDate,toDate,page,limit:20,sortBy:workDate,sortDirection:desc`; summary gets same filters without paging. Correction dialog defaults `status:PENDING,page:0,limit:100` and adds employee/department/date filters. Its reference lists use active employees and departments.
- Attendance monthly, working-hours, overtime-late use one `month` string and optional department/employee code plus `GET /admin/departments?page=0&limit=100`. Their difference is rendering, not endpoint.
- Leave directory uses `employeeCode,status,leaveType,fromDate,toDate,sortBy,sortDirection,page,limit:20`; allocation dialog loads month dashboard/balances/history and active employee options.
- Holiday directory uses `year,active,fromDate,toDate,sortDirection,page,limit:20`; payroll directory uses `month,year,status,employeeCode,page,limit:20,sortDirection:desc`.
- Reference lookups: `listDepartmentOptions` `{page:0,limit:100,sortBy:name,sortDirection:asc}`; `listShiftOptions` and `listOfficeLocationOptions` use the same pagination/sort; `useManagerOptions` and `useEmployeeOptions` use `{page:0,limit:100,employmentStatus:ACTIVE,sortBy:firstName,sortDirection:asc}`. These are bounded to 100 in source, so confirm production cardinality before assuming every option is present.

## Authentication replacement and limits

Legacy `apiClient` uses `src/services/interceptors/auth-interceptor.ts` and `response-interceptor.ts` with the old provider/session/token flow. `src/providers/auth-provider.tsx` restores and refreshes sessions and calls logout from the shared header. These legacy auth dependencies apply to every admin route but are **marked for replacement**, not migration as business APIs:

| Method and legacy path | Request | Declared response | Caller |
| --- | --- | --- | --- |
| `POST /auth/request-otp` | `RequestOtpRequest` (`email`) | `ApiResponse<OtpRequestResponse>` (`expiresInSeconds`) | Legacy login form |
| `POST /auth/verify-otp` | `VerifyOtpRequest` (`email,otp`) | `ApiResponse<AuthenticationResponse>` (`accessToken,tokenType,expiresInSeconds,user`) | Legacy OTP form |
| `POST /auth/refresh` | No body | `ApiResponse<AuthenticationResponse>` | Provider restoration/proactive refresh and Axios interceptor |
| `GET /auth/me` | No query | `ApiResponse<AuthenticatedUser>` | Exported auth service method; no admin page direct call verified |
| `POST /auth/logout` | No body | `ApiResponse<LogoutResponse>` (`loggedOut`) | Shared header via provider |

The legacy `next.config.ts` rewrite proxies `/api/v1/:path*` to Java. Future implementation must route admin business requests through the authenticated Next.js gateway and derive actor identity from the session; this audit does not implement it. Do not place shared secrets or Java URLs in browser code. Reports must preserve binary responses, content type, and download names. No generated OTP is part of these business contracts.

The frontend source proves call sites and declared TypeScript types, not live Java behavior, endpoint availability, file headers, CSV column layouts, or database data. Validate these with integration tests later. The legacy frontend working tree has uncommitted changes, so the reports/XLSX flow may differ from HEAD.

The shared header renders a disabled notification button for admins. Its notification hooks are role-disabled in `src/features/notifications/hooks/use-notifications.ts`, so the employee `/notifications` requests are not admin page dependencies.
