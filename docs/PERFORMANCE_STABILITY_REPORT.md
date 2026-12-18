# PeopleFlow performance and stability work

Source checkout: `9a488a9bb3473d32373e33e0c840f55e724c6f7c` on 2026-12-15. No commit, push, deployment, production database change, or live load test was made.

## Confirmed causes and implemented changes

- The gateway used a hard 30-second `AbortSignal.timeout` and emitted `UPSTREAM_TIMEOUT` before a slow Java response could finish. It now has a 24-second total upstream budget with one jittered retry for transient GET failures (network error or HTTP 502/503/504). Writes and report downloads are never retried. A downstream abort yields status 499 and is not logged as a successful request. The gateway still validates each request's actor and forwards the same request ID and binary body contract.
- Next.js auth created one `MongoClient` per warm instance but called `connect()` on every request. It now shares the connection promise and resets that promise after connection failure. Pool and wait settings are environment driven. Auth validation and active-role checks remain per request.
- Java's base configuration defaulted to `dev`, which enabled DEBUG logging and automatic Mongo index creation. The base and Docker runtime now default to `prod`; production auto-index creation remains disabled unless explicitly enabled. A Mongo settings customizer bounds pool size, checkout, server selection, and read timeouts. Actuator readiness includes MongoDB health; liveness is separate and both health probe paths are permitted by security. Startup now logs context-started and application-ready elapsed time. No global lazy initialization was enabled.
- The admin dashboard already rendered independent sections. Refresh previously cleared all successful data; it now retains previous values and clears each section error when that section succeeds.
- Expo already used TanStack Query and unmounted inactive screens. Current attendance, history, leave balance, and holidays now have explicit freshness intervals. Lower dashboard history, leave requests, and holidays begin loading when scrolled into view. A temporary refetch error no longer hides previously successful data in those sections. Logout and account switch already clear `queryClient`; attendance writes already await server confirmation.

## Exact modified files

- `apps/admin-web/src/lib/gateway/forward.ts`
- `apps/admin-web/src/lib/gateway/forward.test.ts`
- `apps/admin-web/src/lib/auth/runtime.ts`
- `apps/admin-web/src/app/admin/dashboard/page.tsx`
- `apps/employee-mobile/src/query/hooks.ts`
- `apps/employee-mobile/src/screens/HomeScreen.tsx`
- `apps/employee-mobile/src/ui.tsx`
- `services/business-api/Dockerfile`
- `services/business-api/src/main/resources/application.yml`
- `services/business-api/src/main/resources/application-prod.yml`
- `services/business-api/src/main/java/com/hrms/common/config/MongoPoolConfig.java`
- `services/business-api/src/main/java/com/hrms/config/SecurityConfig.java`
- `services/business-api/src/main/java/com/hrms/common/controller/SystemController.java`
- `services/business-api/src/main/java/com/hrms/HrmsApplication.java`
- `docs/PERFORMANCE_STABILITY_REPORT.md`

## Measurements and request counts

| Metric | Before | After |
| --- | --- | --- |
| Deployed Java cold startup | 136.599 seconds in supplied logs | Not measured; deployment required |
| Deployed admin attendance | 7499 ms in supplied logs | Not measured; deployment required |
| Deployed warm common requests | 400–700 ms in supplied logs | Not measured; deployment required |
| Gateway upstream budget | 30 seconds for one request | 24 seconds total including at most one transient GET retry |
| Dashboard first-mount calls | 4 independent reads | 4 independent reads; no successful data cleared on refresh |
| Expo Home initial reads | 11 hook reads | 8 initial hook reads; 3 lower-section reads start on scroll |
| Next Mongo `connect()` calls per warm instance | Called for every auth request | One shared promise after successful connection |
| Transient eligible GET | 1 upstream attempt | At most 2 upstream attempts |
| Attendance or leave mutation | 1 attempt | 1 attempt |

The request counts above are static counts from the current hook and gateway paths, not observed production traffic. No representative concurrency run, 30-minute warm test, Atlas explain, Java cold-start comparison, or p95 measurement was possible locally. The six-second initial Mongo RTT needs driver connection timing, DNS/TLS/Atlas network path, and region evidence before assigning a cause. The 1.4–2.76-second checkout delays cannot be attributed to pool size alone.

## Verification performed

- `JAVA_HOME=C:\Program Files\Eclipse Adoptium\jdk-21.0.13.9-hotspot; mvn -q '-Dtest=HolidayServiceTest,AttendanceMidnightClosureTest' test`: 12 tests, 0 failures, 0 errors. Initial Maven run selected JDK 17 and could not compile Java 21; rerun used JDK 21.
- `npm run test:unit --workspace @hrms/admin-web`: 31 tests passed across 4 files. Initial sandbox run could not spawn Vitest workers (`EPERM`); tests passed outside the sandbox after approval.
- `npm run typecheck --workspace @hrms/admin-web`: passed.
- `npm run typecheck --workspace @hrms/employee-mobile`: passed after the scroll-trigger edit.
- `git diff --check`: passed.

## Remaining blockers and risks

- The holiday exception at `HolidayService.java:152` is not reproduced by this checkout. At that line, `time.companyDate().getYear()` is evaluated only when no year or dates are supplied. The concrete `CompanyTimeProvider.companyDate()` returns `companyNow().toLocalDate()` and cannot return null normally. The deployed artifact's commit and full stack trace, including exception message, are unavailable. No fake company date or empty holiday list was introduced. The holiday endpoint bug is unresolved pending the deployed commit and a reproduction with its actual data and inputs.
- Attendance recovery is idempotent in the existing unit tests and retains `SYSTEM` audit attribution and company timezone. Its read-modify-save loop can still race with a simultaneous punch across instances. It was not moved to background because doing so without an atomic record claim could increase this race. A per-record compare-and-set or transaction design must be validated against Atlas before changing it.
- Admin attendance already uses database pagination and snapshot fields, so this path did not show an N+1 lookup in the inspected controller, service, repository, DTO mapping, or serialization. The two Mongo operations (`find` and `count`) and cold connection path still require staging timing and `explain("executionStats")` for representative filters. No production index was changed.
- `MONGODB_AUTO_INDEX_CREATION` defaults to false in the base configuration. Existing required indexes must be inventoried and compared against production before any controlled index rollout. Index creation requires approval.
- Exact Render, Vercel, and Atlas regions and hosting execution limits were not accessible here. The gateway's 24-second budget must be compared with the actual Vercel function limit and Java/Atlas operation budgets before deployment.
- Selective lazy initialization, a bounded recovery executor, admin-wide query caching, and browser/device navigation measurements are not complete. This is a partial implementation, not a verified production fix.

## Required configuration and deployment verification

1. Set Render `SPRING_PROFILES_ACTIVE=prod`. Set `MONGODB_MIN_POOL_SIZE=2`, `MONGODB_MAX_POOL_SIZE=30`, `MONGODB_MAX_WAIT_TIME=5s`, `MONGODB_SERVER_SELECTION_TIMEOUT=5s`, `MONGODB_SOCKET_TIMEOUT=20s` initially, then tune against Atlas connection limits and observed concurrency. Keep `MONGODB_AUTO_INDEX_CREATION=false`. Use `/actuator/health/readiness` for readiness and `/actuator/health/liveness` for liveness.
2. On Vercel, keep the current Java HTTPS origin and set optional `MONGODB_MIN_POOL_SIZE`, `MONGODB_MAX_POOL_SIZE`, `MONGODB_MAX_WAIT_MS`, `MONGODB_SERVER_SELECTION_TIMEOUT_MS`, and `MONGODB_SOCKET_TIMEOUT_MS` within Atlas connection limits. Confirm Vercel function duration exceeds the 24-second gateway budget plus auth and response overhead. Do not enable shared public caching for authenticated responses.
3. Confirm Render and Vercel execution regions and the Atlas `AP_SOUTH_1` cluster placement; record DNS, TCP, TLS, server selection, connection checkout, command, and total request timings with correlated request IDs. Obtain the deployed Java commit and full holiday stack trace before changing holiday behavior.
4. After an approved deployment, run genuine cold-start, repeated warm paginated admin attendance, simultaneous dashboard, browser module navigation, Expo tab navigation, backend and Mongo failure/recovery, mutation idempotency, logout/account switch, and holiday regression checks. Run a representative 30-minute warm test. Record p50/p95, gateway timeout count, request counts by route, Java startup phases, Mongo pool wait, and explain execution statistics. Compare with targets of common API p95 under 1 second, paginated admin attendance p95 under 2 seconds, and zero gateway timeouts in that controlled test.
