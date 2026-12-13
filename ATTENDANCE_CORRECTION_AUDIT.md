# Attendance correction audit

## Root cause and bugs

- `apps/employee-mobile/src/screens/AttendanceScreen.tsx:80-82` initializes both requested times as empty strings. Previously `apps/employee-mobile/src/ui.tsx:300-334` passed `new Date()` to the native time picker whenever the field was empty. A device clock reading 00:39 therefore appeared as a proposed correction even though the employee had selected no time. The field now accepts an explicit `HH:mm` value and only offers the picker after that value is valid. `apps/employee-mobile/src/correction-time.ts:1-8` returns `null` for an unset time, including at a midnight boundary.
- `apps/employee-mobile/src/screens/AttendanceScreen.tsx:171-179` previously retained times and reason from an earlier day when the calendar opened a new correction. Opening a day now clears those values and resets the checkout date.
- `apps/employee-mobile/src/validation.ts:32-65` previously checked only date shape, so impossible dates could reach Java. It also compared check-in and check-out clock strings without a checkout date. It now validates calendar dates and compares clock times only when both punches are on the same date.
- `services/business-api/src/main/java/com/hrms/attendance/service/AttendanceCorrectionService.java:71-74,212-214,251-253` previously converted both times on the attendance date and rejected a next-day checkout at approval. This made overnight correction impossible despite overnight schedules. The request now accepts an optional `requestedCheckOutDate`, converts local time using `CompanyTimeProvider.companyZoneId()`, and allows the attendance date or following date subject to the assigned schedule window. An omitted checkout date retains same-day behavior for existing callers.
- `services/business-api/src/main/java/com/hrms/attendance/service/AttendanceCorrectionService.java:76-83` previously allowed a checkout-only request earlier than the existing check-in to remain pending until HR approval. Submission now rejects it.

## Contract and flow

`AttendanceScreen.tsx:181-204` validates and submits `{ attendanceDate, missingPunch, reason, requestedCheckInTime?, requestedCheckOutTime?, requestedCheckOutDate? }`. Times are local `HH:mm`, dates are `YYYY-MM-DD`; no JavaScript UTC serialization is applied. The mobile mutation in `apps/employee-mobile/src/query/hooks.ts:148-170` calls `business<Correction>("attendance/correction-requests", "POST", payload)`. `apps/employee-mobile/src/api.ts:33-52,138-158` adds bearer authentication, JSON encoding, a single refresh retry after 401, and unwraps `data` from the response envelope. Network failure becomes `NETWORK_UNAVAILABLE`; HTTP validation errors retain the server message and code. `AttendanceScreen.tsx:203-209` keeps the form open and shows the error if submission fails.

`services/business-api/src/main/java/com/hrms/attendance/controller/AttendanceCorrectionController.java:13-19` requires the EMPLOYEE role and validates the DTO. `services/business-api/src/main/java/com/hrms/attendance/dto/SubmitAttendanceCorrectionRequest.java:8-19` requires date, punch type, and a nonblank reason of at most 1000 characters. `AttendanceCorrectionService.java:65-102` checks active employment, pending duplicates, shift window, existing attendance, and punch eligibility, then stores a PENDING request. `services/business-api/src/main/java/com/hrms/attendance/model/AttendanceCorrectionRequestEntity.java:9-10` has a partial unique index for pending requests. Approval rechecks attendance version and punch eligibility at `AttendanceCorrectionService.java:153-169`; only PENDING requests may be reviewed or cancelled. The backend converts local times to `Instant` in the company zone and returns instants in `AttendanceCorrectionResponse`.

## Tests and results

- Mobile Vitest suite: 9 files, 27 tests passed after the final edits. Includes empty picker initialization, edited and midnight values, separate punch modes, date bounds, missing reason, invalid range, request payload/authentication, success, validation error, and network failure.
- Mobile TypeScript: `npm run typecheck:mobile` passed.
- Backend: `mvn clean test -q` run with Java 21 passed: 128 tests, 0 failures, 0 errors, 16 skipped. The skipped cases include integration tests requiring Docker. The Spring context logged local MongoDB connection failures from background jobs, but Maven exited successfully.

## Remaining risks

- The client has a fixed `Asia/Kolkata` company zone in `apps/employee-mobile/src/attendance-time.ts:1`, while the backend zone is configurable by `COMPANY_TIMEZONE` in `services/business-api/src/main/resources/application.yml:34`. A deployment configured for another zone would show a different company day on mobile; the API contract should eventually expose the configured zone.
- Full backend integration tests depend on Docker or MongoDB availability in the test environment. No live device interaction was available for native picker verification.
