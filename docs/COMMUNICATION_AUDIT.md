# Client-server communication audit (2026-12-13)

The current branch is `main`. Several tracked migration documents were already deleted in the working tree; their committed versions were read with `git show HEAD:docs/...`. No production Java exception trace, gateway log, browser Network entry for the 404, or production MongoDB trace was available.

| Class | Source and evidence | Impact and action |
|---|---|---|
| Confirmed | `apps/admin-web/src/app/admin/dashboard/page.tsx` uses one `Promise.all` for four independent GETs. | One secondary failure suppresses the entire dashboard. Render each section independently. |
| Confirmed | `apps/admin-web/src/lib/gateway/forward.ts` maps every fetch exception, including timeout, to 502 and does not send a request ID to Java. | Failures cannot be classified or correlated. Add stage timing, request ID, and 504 for timeout. |
| Confirmed | `services/business-api/src/main/java/com/hrms/common/exceptions/GlobalExceptionHandler.java` logs only exception class for unexpected failures. | The holiday 500 root cause is absent from this log. Log the server-side exception and ID, keeping the client response safe. |
| Confirmed | `RequestObservabilityFilter` already creates an ID and total timing in Java. | Forward the gateway ID and add useful stage timings. |
| Confirmed | Both reported GETs are allowlisted. The gateway appends `/api/v1` once and preserves `nextUrl.search`. Java accepts the supplied page/limit/sort parameters and runs bounded find plus count queries. | The source does not establish a query-parameter defect. |
| Unverified | The console 404 snippet has no URL or initiator. The web app lacks a `public` directory and explicit favicon, but that alone does not identify the missing resource. | Capture the full browser Network entry. |
| Unverified | Holiday 500 reaches `AdminHolidayController.list` Ã¢â€ â€™ `HolidayService.list` Ã¢â€ â€™ `CompanyHolidayRepositoryImpl.search` if auth succeeds. No production exception trace was supplied. | Correlate a reproduction with the Java exception and Mongo operation. |
| Unverified | Employee 502 can arise from fetch network failure or invalid server configuration. The snippet does not distinguish them. | Correlate gateway stage log with Java ingress using request ID. |

The reported errors do not establish a hosting-plan cause. Sibling source is available: `website/client/src/services/api/api.ts` uses one Axios client with a configured timeout and centralized response-error parser, while PeopleFlow admin pages call `fetch` directly with different parsers and no browser-side timeout. `dashboard/Dashboard/public/js/api.js` uses a same-origin `/api` fetch wrapper, but it also has a distinct server and authentication path. Neither sibling path proves that PeopleFlow shares their backend or infrastructure. No production settings, data, or indexes were changed.

## Verification and staging evidence needed

Gateway tests verify both reported URLs, actor headers, status/body forwarding, timeout classification, empty and non-JSON responses, and binary bytes. The Java unit suite completed with 173 recorded tests, zero failures/errors and 16 skipped integration cases because Docker was unavailable. The full admin web suite had 27 passing tests; 16 auth integration tests could not start without a dedicated local Mongo replica set or `MONGOMS_SYSTEM_BINARY`. Admin web lint, typecheck, and production build passed.

For staging, capture the complete 404 Network row (URL and initiator), then reproduce both GETs with the returned `X-Request-ID`. Compare `gateway_request` stage timings with `java_request` and `java_unexpected` entries for the same ID. A holiday 500 needs the Java root exception type/location and Mongo command timing or profiler output before changing its repository query. An employee 502 needs the gateway `stage`, `errorType`, and evidence of whether Java logged the request. No production index or database operation is proposed from the source alone.
