# PeopleFlow Android app: progress and blocker audit

Audit date: 2026-12-10. Scope: current `new-hrms` working tree, read only except this report and the narrow correction in `IMPLEMENTATION_STATUS.md`. No build, test, installation, network request, database access, or device run was performed for this audit. “Passed” below means a prior recorded result, not a check rerun today. The mobile changes and generated `android/` tree are uncommitted.

## Executive summary

The Expo app contains substantial employee UI and an employee-scoped Next.js authentication/API client. It is **not a completed Android app**: no end-to-end employee workflow or physical device behavior has been verified, the last saved native release builds failed on unavailable offline Gradle artifacts, and no installable APK was found. The payslip DTO mismatch identified in this audit was corrected in the focused follow-up below. `packages/contracts` remains a placeholder; mobile DTOs are local handwritten types.

Status terms: **Complete** requires implementation plus relevant successful tests; **Partially complete** means meaningful code exists but integration, UI, or device verification is missing; **Not implemented** means no meaningful code; **Blocked** means a named dependency prevents the next verification/build step. A source path and “prior recorded” test result do not imply current runtime success.

## Feature-by-feature status

| # / feature | Status | Code present | Missing, risk, and test evidence |
|---|---|---|---|
| 1 OTP request and verification | Partially complete | `apps/employee-mobile/App.tsx:44-49`, `src/api.ts:68-76`; Next `apps/admin-web/src/app/api/auth/{request-otp,verify-otp}/route.ts` | Email validation, six-digit entry, expiry and resend timer, employee scope exist. No real OTP email, account, or Android screen flow verified. Prior mobile unit test checks request payload and credential storage; Next route tests are recorded in `IMPLEMENTATION_STATUS.md`, not live delivery. |
| 2 Session persistence and restoration | Partially complete | `src/api.ts:55-109`, `App.tsx:31-41`; Next `api/auth/{refresh,me}/route.ts` | Refresh credential uses SecureStore; access stays in memory; startup refresh and current-user check exist. No process restart, device SecureStore, or live rotation test. Prior unit tests cover mocked rotation, concurrent refresh, offline retention, rejected account. |
| 3 Logout and expired session | Partially complete | `src/api.ts:112-143`, `App.tsx:34,49-51`; Next `api/auth/logout/route.ts` | Logout clears local credential and tries server revocation; 401 triggers refresh or sign-in. If offline, server revocation is unconfirmed. Sign-out error is stored after setting signed-out state. Prior mocked logout/401 unit tests pass; no live revocation/device test. |
| 4 Dashboard with real API data | Partially complete | `App.tsx:65-75` | Seven gateway calls populate attendance, leave, holiday, unread, payroll cards. Failed individual calls are collapsed into a generic warning and empty looking sections. No response-contract or live dashboard test. |
| 5 Attendance check-in/check-out | Partially complete | `App.tsx:78-84`, `src/validation.ts:39-46`; Java `attendance/controller/AttendanceController.java` | Native action sends GPS coordinates and measured accuracy to Next gateway. Java owns punch rules. No device punch or backend integration test for this client. GPS helper has one prior unit test. |
| 6 Location permission and geolocation | Partially complete | `App.tsx:81`, `app.json`, `android/app/src/main/AndroidManifest.xml` | Foreground permission, service-enabled check and high-accuracy position request exist. Denied/approximate permission behavior and GPS accuracy on Android are unverified. Android manifest also contains generated storage, overlay and vibrate permissions beyond the two requested location permissions; release permission review remains. |
| 7 Geofence validation and feedback | Partially complete | `App.tsx:81`, `src/validation.ts:49-63`; Java `attendance/service/GeofenceService.java` | Java validates assigned office radius and maximum GPS accuracy; mobile maps matching error codes. Success UI says “geofence verified.” No real coordinate/device geofence test; local 1000 m accuracy ceiling is looser than a potentially smaller office ceiling, which Java rejects. |
| 8 Attendance history and corrections | Partially complete | `App.tsx:79-84`, `src/models.ts`, `src/validation.ts:27-37`; Java attendance controllers | Paged history, sessions, correction request/history/cancel UI exist. No live history/correction test or screen test. Prior validation unit test covers required times/order, not server acceptance. |
| 9 Leave balances and applications | Partially complete | `App.tsx:87-92`, `src/validation.ts:15-25`; Java `leave/controller/{LeaveController,EmployeeLeaveAllocationController}.java` | Annual and monthly balance calls, native date controls, type/reason validation, apply action exist. Monthly balance errors are silently replaced with `[]`; no live application test. Prior validation unit test covers a few date/reason rules. |
| 10 Leave history and status | Partially complete | `App.tsx:87-92` | Paged request list, details, status, remarks and pending cancellation exist. No live list/detail/cancel or screen test. |
| 11 Notifications and unread state | Partially complete | `App.tsx:99`, Java `notification/controller/NotificationController.java` | Paged inbox, unread count, mark one/all read exist. No live state transition or UI test. No push delivery; migration map treats push as separate work. |
| 12 Employee profile | Partially complete | `App.tsx:101`, Java `employee/controller/EmployeeController.java` | Read-only `/employees/me` fields, address and emergency contact are rendered. No live ownership/field rendering test. Empty profile section can display when request fails. |
| 13 Other legacy employee workflows | Partially complete | `App.tsx:95,98`, `src/payslip.ts`; `docs/EMPLOYEE_EXPO_MIGRATION_MAP.md` | Holidays and payroll list/payslip detail have UI; check-in and salary aliases are folded into tabs. No `GET /attendance/me?date=` detail view, distinct salary panel, push, or deep-link handling. The four payslip identity/salary fields now match Java `payroll/dto/EmployeePayrollResponse.java`; one fixture test of the screen's display-data preparation passed. No native screen or live payroll test. |
| 14 Navigation and UI | Partially complete | `App.tsx:11-12,42,50-51`, `src/ui.tsx`, `index.js` | Seven horizontal tabs and Android Back-to-Home exist. No native navigator, deep-link routing, accessibility or device layout test. Tab bar is horizontally scrollable; only source inspection confirms it. |
| 15 Loading, empty, validation and error states | Partially complete | `src/ui.tsx`, `src/validation.ts`, `App.tsx` | Shared loading, refresh, error, and empty UI exists; OTP/leave/correction validation exists. `useData` keeps old data on a later failed load; several sections render “empty” when data is unavailable; dashboard loses per-call error detail and monthly leave failure is swallowed. No rendering/state transition tests. |
| 16 Gateway authorization and ownership | Partially complete | `src/api.ts:123-143`; Next `lib/gateway/{allowlist,forward}.ts`, `lib/auth/employee-token.ts`; Java `auth/security/InternalGatewayAuthenticationFilter.java` | Next allowlists employee methods/paths, validates bearer session and derives actor; Java reloads active user and reciprocal active employee link; Java services use principal ownership. Prior Next gateway unit tests cover selected scope/forgery cases and mobile client tests reject admin paths. No live Next-to-Java employee ownership, staging account, or ingress test. |
| 17 Android permissions and app configuration | Partially complete | `app.json`, `android/app/src/main/AndroidManifest.xml`, `android/gradle.properties` | Package `com.peopleflow.employee`, portrait orientation, Expo location/SecureStore/date-picker plugins and native files exist. Generated manifest needs a final permission/backup/security review; no installed Android app test. Public `EXPO_PUBLIC_API_BASE_URL` is required at bundle time; configured target was not contacted. |
| 18 EAS, signing and build | Blocked | `eas.json`, `android/app/build.gradle`, ignored `android/keystore.properties` and keystore presence, `README.md` | Internal APK profiles and local release signing wiring exist. EAS project linkage, credentials, and EAS run are unverified. Local Gradle release build fails in saved logs because offline dependencies are missing. No APK found. |
| 19 Automated tests | Partially complete | `src/api.test.ts` (7), `src/validation.test.ts` (3), `src/payslip.test.ts` (1), root/mobile package scripts | The focused payslip fixture test passed **1/1** on 2026-12-10, and mobile TypeScript passed. Ten other mobile unit tests and Android Hermes export were previously recorded, not rerun here. No screen, native permission, gateway-to-Java, staging, or APK smoke tests. There is no mobile lint script. |

## Checks and build status

| Check | Status / known command | Evidence and limitation |
|---|---|---|
| TypeScript | **Passed** on 2026-12-10; `npm run typecheck:mobile` (`tsc --noEmit`) | Exit code 0 after the focused payslip changes. |
| Lint | **Not run / no mobile lint script** | `apps/employee-mobile/package.json` has `typecheck`, `export`, `test`, but no `lint`. Admin lint passes recorded elsewhere do not cover mobile. |
| Expo Android export | **Passed previously**, latest tree unverified; `npm run export:mobile` (`expo export --platform android`) | Status document records Hermes export. `apps/employee-mobile/dist/` exists, but its directory timestamp (2026-12-09 22:23) precedes the latest `App.tsx` timestamp (22:26). No retained success log; no current export was run. |
| Android Gradle release | **Failed** in two retained offline attempts; intended command `gradlew :app:assembleRelease` per mobile README, with offline mode evident from logs | `.build-tools/offline-build.log`: `Could not download react-android-0.88.1-release.aar ... No cached version available for offline mode`, likewise Hermes; `BUILD FAILED in 1m`. `.build-tools/offline-local.log`: `No cached version of org.jetbrains.kotlin:kotlin-build-tools-impl:2.2.10 available for offline mode` and `Could not resolve com.google.prefab:cli:2.1.0`; `BUILD FAILED in 2m 31s`. Exact shell invocation/flags were not retained. An earlier interrupted NDK installation is mentioned in status documentation, but no retained NDK error was found. |
| EAS build | **Not run / unverified** | `eas.json` defines `preview` and `production-apk` internal APK profiles. No EAS build record or output artifact was found locally. Project/account and remote credentials are unverified. |
| Release APK | **Failed to produce a verified artifact** | No `.apk` or `.aab` found under `apps/employee-mobile/android/`, including `android/app/build/outputs/`; no installable APK currently exists in the inspected repository. The docs' “build is in progress” statement is stale relative to saved `BUILD FAILED` logs dated 2026-12-09/10. |

## Confirmed blockers and causes of repeated work

1. **Native dependency cache is incomplete.** The two saved Gradle logs above show missing offline React Native/Hermes/Kotlin/Prefab artifacts and terminal `BUILD FAILED`. This blocks release APK generation. It can be addressed in a later build task by making verified Maven repositories reachable or obtaining a complete dependency cache; it needs network/build-environment access, not a source refactor. The 781 MB NDK archive and local build-tool downloads under `.build-tools/` also show why repeated native setup consumed time. The saved logs do not establish a Java or TypeScript compilation defect.
2. **No verified employee staging path.** `IMPLEMENTATION_STATUS.md` records an empty `stage` database without approved user/employee fixtures or indexes, unverified SMTP/OTP delivery, a configured Render health timeout, and no confirmed deployment of the current gateway/Java code or ingress rules. This blocks legitimate end-to-end OTP, ownership, geofence, leave, notification, and payroll verification. Local source can be reviewed, but the live prerequisites require approved staging configuration, credentials, data setup and a reachable deployment. None was accessed in this audit.
3. **Payslip DTO mismatch resolved locally on 2026-12-10.** The Java detail DTO names differed from the mobile model/UI as originally listed in feature 13. The four fields now match and a focused fixture test passed. Live rendering remains unverified.
4. **Completion target combined several independent gates.** The previous work attempted auth, all employee screens, native configuration, large Android SDK/NDK setup, release signing and live validation in one task. Source-only success did not close APK/device/staging gates. The lack of a retained successful build log and the stale “in progress” status made repeated attempts hard to distinguish from completion. This is an observed scope/evidence problem, not a proven hung test.

### Suspected or unverified issues, not confirmed blockers

- Expo SDK/native plugin runtime compatibility, generated extra Android permissions, approximate-location handling, SecureStore backup behavior, date/time picker behavior and deep links need an installed-device check. TypeScript and JS export cannot establish these.
- EAS account/project binding and remote signing credentials are not evidenced in `eas.json`; whether EAS can build is unknown.
- The mobile DTOs are handwritten and `packages/contracts` contains no shared types. Other contract drift is possible, but the payroll mismatch above is the only mismatch confirmed in this audit.
- No current mobile lint result exists. No saved logs prove a current TypeScript, Expo export, or test failure. No evidence establishes that a test hangs.

## Remaining work in priority order

Each milestone is deliberately small. Estimates are active engineering time excluding external waiting and Android dependency downloads.

### Critical blockers

1. **Resolve offline Gradle artifacts and capture one terminal release-build result** (0.5–1 day plus download time). Depends on approved network/cache access; independent of staging. Stop after the first definitive failure if a new native error appears.
2. **Establish approved staging readiness** (external coordination, then 0.5–1 day verification): reachable deployed Next and Java versions, matching server secrets/HTTPS ingress, SMTP/Firewall, indexes and designated employee/assignment/office fixtures. Depends on owner/platform action; independent of local Gradle setup.

### Core feature completion

3. **Correct payroll detail DTO mapping and add a Java-response fixture check — completed locally on 2026-12-10.** The native/live check remains in milestone 8.
4. **Check remaining employee screen contracts and close demonstrated UI gaps** (0.5–1 day): dashboard partial failures, leave monthly-balance error, profile empty state, legacy attendance day detail/salary presentation where required. Source review is independent of staging.

### Integration and security

5. **Run a focused employee gateway ownership/route integration matrix in isolated test infrastructure** (0.5–1 day). Depends on a test Mongo/Java setup, not necessarily staging; cover active/inactive, cross-user IDs, forged headers, access expiry, and response shapes.
6. **Run approved staging OTP → refresh → gateway → employee workflow checks** (1–2 days). Depends on task 2, then checks punches/geofence/permissions, correction, leave/cancel, notifications, payroll, profile and logout with designated accounts. Device checks also depend on an installable app from task 1.

### Android build and APK

7. **Audit merged release manifest and signing inputs, then produce and verify a signed APK** (0.5 day after task 1). Confirm file, signature, package/version and public API origin. EAS is an alternative path but needs verified project/account/credential configuration; no EAS result can currently be claimed.

### Final verification

8. **Install on a physical Android device and run a concise release smoke matrix** (0.5–1 day after tasks 2, 6 and 7): cold start/restoration, OTP, offline/401, precise/denied location, inside/outside geofence, leave, notification read state, payslip, Back and logout. Record exact result and artifact hash; only then consider employee features complete.

**Focused payslip follow-up (2026-12-10):** `src/models.ts` and `App.tsx` now use Java's `employeeName`, `employeeCode`, `department`, and `monthlyFixedSalary`. `src/payslip.ts` prepares those display values, and `src/payslip.test.ts` tests a typed Java-shaped fixture. The other displayed fields were checked against the same Java DTO. `npm run test --workspace @hrms/employee-mobile -- src/payslip.test.ts`: **1 file, 1 test passed** on the single retry outside the sandbox (first run could not spawn a Vitest worker: `spawn EPERM`). `npm run typecheck:mobile`: **passed**. No Android build or live check was run.

**Recommended next bounded implementation task:** Review the remaining employee screen contracts against Java DTOs and fix only confirmed mismatches, with focused fixture tests. Keep Android build and staging validation as separate milestones.

## Files and evidence inspected

`apps/employee-mobile/{App.tsx,index.js,app.json,eas.json,package.json,README.md,tsconfig.json,.env.example}`; `apps/employee-mobile/src/{api.ts,api.test.ts,errors.ts,models.ts,ui.tsx,validation.ts,validation.test.ts}`; generated `android/{app/build.gradle,app/src/main/AndroidManifest.xml,gradle.properties}` and build output directories; ignored `.build-tools/{offline-build.log,offline-local.log,gradle-jstack.txt}` and `dist/` metadata; root `package.json`, `.gitignore`, `package-lock.json`; `packages/contracts/`; Next auth routes, employee token, gateway allowlist/forward/tests; Java employee/attendance/leave/holiday/payroll/notification controllers and DTOs, geofence service and gateway identity filter; `docs/{IMPLEMENTATION_STATUS.md,EMPLOYEE_EXPO_MIGRATION_MAP.md,DEPLOYMENT_GUIDE.md}`; `git status --short` and current Git diff. Build logs were read but no Gradle process was launched.
