# Staging performance diagnosis

Date: 2026-12-14. Source checkout: `7ce4e897ec29080e174684e0c6a801e3a627af08` (`main`). This report uses the production log excerpts supplied in the conversation and local source/tests. No staging log access, deployed artifact identifier, JVM metrics, thread dumps, Mongo driver event logs, or complete holiday stack trace was supplied. This checkout cannot establish which commit is running in staging.

## Latency evidence

| Group | Route | Java total | Actor | Mongo checkout | Mongo command | Server selection / GC / threads |
|---|---|---:|---|---|---|---|
| Concurrent slow | `/holidays/upcoming` | 7297 ms | unavailable | unavailable | unavailable | unavailable |
| Concurrent slow | `/leaves/me` | 7404, 7501 ms | unavailable | unavailable | unavailable | unavailable |
| Concurrent slow | `/notifications/unread-count` | 7302 ms | unavailable | unavailable | unavailable | unavailable |
| Concurrent slow | `/holidays` (500) | 7596 ms | unavailable | unavailable | unavailable | unavailable |
| Later fast | `/holidays`, `/employees/me`, `/attendance/me`, `/leaves/me`, `/notifications` | 499, 409, 476, 400, 431 ms | unavailable | unavailable | unavailable | unavailable |

The concurrent delays are correlated in time, but their common stage is **not established**. A 7-second total is not evidence of pool exhaustion, a slow Mongo command, server selection, GC, or thread contention. No before/after production performance claim is possible.

## Instrumentation validation

`MongoCommandTimingConfig` previously used a `ThreadLocal` start time for connection checkout. Driver completion callbacks may run on another thread, so it could miss timings or pair work incorrectly. It now uses the driver's completion-event elapsed time, independent of Mongo command elapsed time. Failed checkout and command events are logged regardless of duration; successful events log at 250 ms or above. This is constant work per event and emits no query bodies, records, credentials, or connection strings. The listener uses MDC *at the completion callback*. When MDC is absent it logs `requestId=null`, preventing false correlation. It does **not** guarantee cross-thread request ID propagation. Tests check listener registration, threshold, failed-operation logging, and absence of stale IDs. The focused Maven run `-Dtest=MongoCommandTimingConfigTest,AttendanceMidnightClosureTest,AuditServiceTest` passed on Java 21. Server-selection time before checkout/command dispatch is not measured by this listener. The checkout event elapsed time includes waiting for a connection; command elapsed time is separate and must not be summed as a single serial span without a request timeline.

The trusted gateway filter performs `users.findById` and for employees `employees.findByUserId`. Holiday, attendance, leave, notification, payroll, and profile services also look up the employee for their own active/ownership rules. This repeats a Mongo lookup within a request, but the contribution to the 7-second group is unknown. Reusing a request-scoped verified employee is technically possible if it retains the reciprocal active linkage and service-specific ownership checks; no reuse change was made without stage measurements and endpoint regression coverage.

## Holiday exception

The supplied log reports `NullPointerException` at `HolidayService:140`. The source at this checkout has `time.companyDate().getYear()` on that line when no date/year filter is supplied. The concrete null operand is not proven: the log contains only root location, not the JVM's helpful NPE message or complete stack. `CompanyTimeProvider.companyDate()` derives from `Clock` and `ZoneId`, both constructor dependencies, and does not return null by source contract. A nullable holiday record is not accessed at that line. Verify the deployed artifact commit/hash and capture a server-side stack trace plus the NPE message for one staging request ID. No fallback date or holiday business-rule change was made.

## Attendance recovery

The source-confirmed startup failure was `audit.record(null, ...)` after closing a prior-day session; `AuditService` dereferenced the null actor. Existing edits replace it with explicit `recordSystem` attribution on both scheduled and employee-specific closure paths. Tests cover prior-day closure, status and zero worked time, repeated idempotent closure, one save, startup recovery, and the `SYSTEM` audit actor. These are local unit tests with mocked repositories. Staging still must verify an actual unfinished previous-day record is closed once and its audit row has `actorId=SYSTEM`, `actorRole=SYSTEM`. No production record was changed here.

## Staging measurements required

1. For the same request IDs, collect `java_request`, `actor_resolution`, `mongo_checkout`, `mongo_command`, and service-stage entries. Missing checkout/command entries can mean operations were below 250 ms or callbacks lacked MDC; absence alone does not prove Mongo was fast.
2. Record the deployed Java artifact commit/hash and exact holiday NPE stack/message. Compare line 140 in that artifact with this checkout.
3. If total time remains unexplained, capture Mongo server-selection/connection-establishment timing, a thread dump during the slow group, JVM GC pauses, and request executor queue/active-thread metrics. Correlate timestamps, not only endpoint names.
4. Repeat one slow and one fast staging sample after instrumentation is deployed. No deployment was performed by this audit.

No pool limits, indexes, production data, hosting plan, authentication, attendance rules, or architecture were changed.
