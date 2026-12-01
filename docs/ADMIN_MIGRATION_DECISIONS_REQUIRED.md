# Admin migration decisions required

Read-only comparison on 2026-12-01. Legacy frontend: `../client`, `HEAD e667dd8c019f3aecd1ec51b1ea0bb01308cec5d9`. Legacy Java backend: `../server`, clean working tree at `HEAD 8cc3e8da8965eeca3d67fc1c652c22bad8e74548`. These paths are relative to the `new-hrms` project root. Only `new-hrms/docs` was edited.

## 1. Dashboard and reports source snapshot

`git diff` and `git ls-tree` show that the dashboard `page.tsx` is the only tracked file changed within dashboard/reports. Its original 77-line client component is now an 8-line Server Component wrapper importing `./dashboard-client` and exporting `instant = false`. The new untracked `dashboard-client.tsx` contains **exactly the 77 original lines** from `HEAD` (`Compare-Object` found zero differing lines). Its widgets, query hook, refresh button, labels, and layout are unchanged by this split. The separate `src/constants/navigation.ts` diff adds the `FileDown` import and the `/admin/reports` sidebar link; no other navigation lines changed.

`HEAD` contains no `src/app/(admin)/admin/reports/` route and no attendance Excel export helper. The current working tree adds untracked `reports/page.tsx` (same wrapper pattern with `instant = false`), `reports/reports-client.tsx` (month/year picker and six download cards: five CSV report types and attendance XLSX), `src/features/attendance/services/attendance-excel-export.ts` (authenticated Axios Blob download with XLSX `Accept` header), and its Vitest unit test. The reports client uses `URL.createObjectURL`, an anchor, and a generated filename; errors show a generic retry message. Java has matching report controllers in its clean `HEAD`, but this is source evidence, not proof of a deployed pairing.

| File in `../client` | Git status | SHA-256 of inspected working-tree bytes |
| --- | --- | --- |
| `src/app/(admin)/admin/dashboard/page.tsx` | Modified | `16EF63FA990DF79C71CED45FBC1A9D161AAB9F98E8A33520A8AD5D8705299DE4` |
| `src/app/(admin)/admin/dashboard/dashboard-client.tsx` | Untracked | `971EEA688E8AFDABE32DDA5252BC7AB43DE0A7433FAC79E74EF6D8E0CFF829EB` |
| `src/app/(admin)/admin/reports/page.tsx` | Untracked | `7F6D5841216B5AFB5DEB37FCAB6156960C8D61D204B56FF6C6492057FE3E132E` |
| `src/app/(admin)/admin/reports/reports-client.tsx` | Untracked | `BBB315BEF9731F97F5B4272943B3B0EC300BC618D2734FA470FC46E7D64A4DB9` |
| `src/features/attendance/services/attendance-excel-export.ts` | Untracked | `AD3A5D942430A07619905B5EDD2211552ADC1352B58A5D42706F4A8E85226B4F` |
| `src/features/attendance/services/attendance-excel-export.test.ts` | Untracked | `56DAEA0FA85E0325662FAD7230565231C9E5EA06789F40A187308FE7AC10034A` |
| `src/constants/navigation.ts` | Modified | `3BD6173F6E360137408923720B2B0A1168F0AFBBC6C2EAD56BFA46B8D0A6DE4C` |

Other frontend changes (deleted reports, leave and auth-interceptor tests) exist but are outside the dashboard/reports diff. Do not interpret the whole working tree as a reviewed revision.

**Recommended source revision:** use frontend commit `e667dd8` as the tracked baseline, then use the seven exact dashboard/reports/navigation working-tree files above as an explicit, hash-pinned overlay **if the owner approves this snapshot**. This preserves the current reports workflow, which is absent from `HEAD`, while keeping unrelated uncommitted changes out. Recheck hashes before later migration; any mismatch calls for renewed review. A single committed legacy revision containing these files does not currently exist in the local reference. This recommendation authorizes no copying or legacy commit.

## 2. Existing responsive navigation

Sources: `src/components/layouts/{dashboard-shell,dashboard-sidebar,dashboard-header,mobile-navigation,page-container,page-header}.tsx`, `src/components/ui/sheet.tsx`, `src/app/globals.css`, `src/constants/navigation.ts`. The source uses Tailwind `sm`, `md`, `lg` classes with no inspected breakpoint override; the usual Tailwind thresholds are 640, 768, and 1024 CSS px. These are CSS viewport widths, not device names.

| Viewport | Verified legacy behavior |
| --- | --- |
| Desktop, `lg` and wider (`≥1024px`) | Sticky sidebar visible for full viewport height (`h-svh`), 16.5rem wide or 5.25rem when collapsed by button. Collapse state is local to `DashboardShell` and does not persist across reloads. Sidebar sections/submenus scroll independently; active links use path matching. Header is 5rem high, 2rem horizontal padding. Mobile drawer trigger is hidden. |
| Tablet, `md` through below `lg` (`768–1023px`) | Sidebar is `hidden`; header shows a menu button (`lg:hidden`) that opens the `Sheet` navigation. Header account name is visible from `md`; content tables generally show from `md`. Header remains 4rem high. |
| Mobile, below `md` (`<768px`, including below `sm`) | Same `Sheet` navigation trigger; account name is hidden. Directory tables switch to cards at `md`, filters/page headers stack at `sm`; page container padding decreases. Body has 320px minimum width. Below `sm`, help button and header subtitle are hidden. |

The agreed admin direction removes mobile website navigation. Under the existing code, removing `MobileNavigation` while retaining `hidden ... lg:flex` on the sidebar leaves **no primary navigation below 1024px**. These are the two requested options for a later implementation decision:

| Option | Behavior and impact | Approval issue |
| --- | --- | --- |
| Collapsible sidebar drawer below `lg` | Reuse the admin navigation data in an off-canvas drawer while keeping the permanent desktop sidebar. Preserves section access and existing narrow-screen content layout. This is functionally a mobile/tablet navigation control, so it requires an explicit exception to the prior “remove mobile website navigation” direction. It can be built from the existing `Sheet` pattern without redesigning screens. | Approve whether a narrow-screen admin drawer is permitted. |
| Hide sidebar below `lg` without a drawer | Matches the requested removal of mobile navigation, but direct URLs and in-page links become the only way to reach most sections. It fails navigability for admins on narrower windows and tablets. Responsive content cards remain usable when reached directly. | Approve this limitation explicitly if intended, including supported minimum viewport. |

No navigation option was implemented.

## 3. Frontend versus Java source contracts

Sources: frontend `src/features/*/services/*-service.ts`, `src/features/*/types/*-types.ts`, `src/services/api-contract.ts`, reports client; Java `src/main/java/com/hrms/*/controller/*Controller.java`, `src/main/java/com/hrms/*/dto/*Response.java`, `src/main/java/com/hrms/common/{responses,exceptions}`. Comparisons concern checked-in Java source at `8cc3e8d`, not production.

| Area | Source finding | Classification |
| --- | --- | --- |
| JSON envelope and errors | Frontend `ApiResponse<T>` expects `success,message,data,timestamp`; Java `ApiResponse<T>` record has those four fields. Frontend `ApiErrorData` expects `code,path,details`; Java `ApiError` record and `GlobalExceptionHandler` emit them inside a failed `ApiResponse`. | Confirmed source match. |
| Admin route methods and query names | The inspected controllers expose the mapped employee, department, shift, office, assignment, attendance, leave/allocation, holiday, payroll/salary, monthly attendance report, CSV, and XLSX paths with the methods documented in `ADMIN_API_DEPENDENCY_MAP.md`. Query names align with corresponding frontend service params. | Confirmed source match for mapped calls. |
| Main paginated responses | Java employee, department, shift, office, attendance, leave, holiday records have `content,page,limit,totalElements,totalPages,first,last`; payroll has `items,page,limit,totalItems,totalPages,hasNext,hasPrevious`, matching the declared frontend types. | Confirmed source shape match. |
| Attendance correction request list | Frontend declares `AttendanceCorrectionPageResponse` with `content,page,limit,totalElements,totalPages,first,last`. Java `AdminAttendanceCorrectionController.list` returns `ApiResponse<org.springframework.data.domain.Page<AttendanceCorrectionResponse>>` directly, with Spring Page serialization rather than that custom record. The current dialog reads `content` but not its declared `page`/`limit` fields. | **Confirmed type mismatch**; exact wire shape still needs serialization test. |
| Scalar and null typing | Java uses `LocalDate`, `Instant`, and `BigDecimal` where frontend declares string dates and number values. This is compatible only if serialization yields expected ISO text and numeric JSON; Java nullable record fields (for example optional employee fields and correction request `departmentId`) can serialize as `null` while some frontend fields are typed only optional. | Source-level typing gap; exact wire behavior unverified. |
| Shift working days | Java response uses `Set<DayOfWeek>`; frontend uses `DayOfWeek[]`. JSON should be an array, but element ordering is not promised by `Set`. | Shape likely matches; ordering unverified. |
| CSV and XLSX reports | Java `AdminMonthlyReportController` supports exactly `attendance`, `leave`, `payroll`, `employee_summary`, `complete_monthly_report` and returns `text/csv` bytes. `AdminAttendanceExcelController` returns XLSX bytes with matching MIME type. Both require integer `month,year` and set attachment headers. Frontend intentionally treats both as `Blob` outside `ApiResponse<T>`. | Confirmed source match for paths, types, params, binary response category; contents unverified. |

No live requests, browser runs, database reads, or deployments were used. The frontend and Java repos may be deployed at different commits. Source inspection does not establish production response compatibility, actual Spring `Page` JSON, report contents, CORS/gateway behavior, or user-visible parity. Later contract tests should serialize representative Java DTOs and `Page`, exercise all admin endpoints through a test gateway, and validate binary downloads and nullable values. Do not change Java business API behavior to paper over a frontend type declaration.

## Human approval needed before screen migration

1. **Source snapshot:** approve the `e667dd8` tracked baseline plus the seven hash-pinned working-tree files, or name a different reviewed revision. Reports have no committed frontend revision in the current local reference.
2. **Narrow-screen navigation:** approve a sidebar drawer as an exception to the “remove mobile navigation” instruction, or explicitly accept no primary navigation below `lg` and define the supported viewport width.
3. **Contract handling:** approve planning to correct the frontend-only attendance correction page type (or adapt at the new gateway) after a Java serialization test, without changing the Java endpoint. Confirm that representative non-production backend responses may be used in the implementation phase to validate nullable/date/decimal and binary behavior. No production access is assumed.

No screen migration, authentication implementation, or API change follows from this document automatically.
