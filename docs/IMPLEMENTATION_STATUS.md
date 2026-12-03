# Implementation status

## Completed in the foundation task

- Created a separate `new-hrms/` directory because the parent `attendance/` workspace already contains legacy checkouts and planning documents.
- Created the planned `apps/admin-web/`, `apps/employee-mobile/`, `packages/contracts/`, `services/business-api/`, and `docs/` structure.
- Added npm workspaces, a root lockfile, and a minimal Next.js 16.4.6 TypeScript admin application scaffold. The patched 16.4.x release avoids the warning raised by the initially selected legacy version during build.
- Added a root README and copied the nine architecture/audit/migration documents for local reference.

## Completed in the first admin UI slice

- Used only committed legacy frontend `e667dd8c019f3aecd1ec51b1ea0bb01308cec5d9` as the source. Copied its `dashboard-brand.tsx`, `dashboard-sidebar.tsx`, `button.tsx`, `lib/utils.ts`, `page-container.tsx`, and `globals.css` into `apps/admin-web/src/`; no legacy working-tree file was copied.
- Recreated the committed admin-only navigation data and types, preserving the section order, destinations, icons, active states, Attendance submenu, desktop sidebar widths, and collapse control. The uncommitted top-level Reports link was excluded.
- Added `DashboardShell` and `DashboardHeader` with the legacy spacing, title logic, and visual styling. The navigation data is imported within the client shell because Lucide icon components cannot cross the Server Component boundary as props.
- Added an `/admin` layout, `/admin` and `/` redirects to `/admin/dashboard`, and a minimal dashboard landing page to verify the shell. No dashboard widgets or other admin screens were migrated. Navigation links to future routes currently lead to 404 until those routes are implemented.
- Omitted legacy identity/account display, login/logout, auth guard, PWA install, notification controls, and the mobile/tablet drawer. The header retains the legacy page title, subtitle, and inert help icon. No identity or role is fabricated.
- Added only shell dependencies to `@hrms/admin-web`: `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `tailwindcss`, and `@tailwindcss/postcss`. Added `postcss.config.mjs` without changing the root workspace or Next configuration.

## Pending

- Migrate the existing admin dashboard widgets and remaining routes, forms, API services, and workflows in later approved slices without redesign.
- Initialize the employee-only Expo app and implement native versions of the existing employee screens.
- Extract portable DTOs, Zod schemas, query logic, and pure business utilities into shared packages as warranted.
- Complete the admin authentication staging checks described below. The MongoDB integration suite has passed locally; employee authentication and the protected business API gateway remain future phases.
- Migrate Java business service code to the new project; keep legacy Java authentication until the replacement boundary is ready and tested.
- Verify MongoDB identity links, hosting connectivity, SMTP, shared-secret deployment, and in-app notification behavior before cutover.

## Blockers and boundaries

- Production database records, credentials, deployment topology, and SMTP delivery were not inspected or modified.
- `client/` and `server/` are read-only reference repositories. Both reported clean Git working trees at the end of Phase 2.
- No business APIs, geofencing improvements, database migration, deployment, commit, or push has occurred. Java authentication and email remain active in the legacy backend.
- The shell now requires an admin session. Future business routes are not functional yet. Below 1024px there is intentionally no primary navigation, per the approved decision.
- The production build needs access to the Geist Google Font and permission for Next.js worker processes in this environment; the final build passed when run with those permissions.

## Checks

- `npm install --no-audit --no-fund`: passed; generated `package-lock.json`.
- `npm ls --workspaces --depth=0`: passed; all three JavaScript workspaces are recognized.
- `npm run lint:admin`: passed.
- `npm run typecheck:admin`: passed.
- `npm run build:admin`: passed with Next.js 16.4.6; `/` and `/_not-found` generated. The first build with the legacy patch version hit a sandbox worker `spawn EPERM`; rerunning with worker permission passed. No application code change was needed for that error.
- Legacy frontend and backend Git statuses were checked after setup; the backend remained clean, and the frontend showed the same pre-existing working-tree changes found before setup. Neither checkout was edited.

## First admin UI slice checks

- `npm run lint:admin`: passed after correcting a PostCSS export style warning.
- `npm run typecheck:admin`: passed.
- `npm run build:admin`: passed; `/`, `/admin`, and `/admin/dashboard` were generated. Earlier sandbox runs failed on Google Font network access and then `spawn EPERM`; the final permitted run passed.
- Headless Edge against the built app: `/admin/dashboard` rendered the shell, PeopleFlow title, and Workforce overview placeholder. Dashboard link had `aria-current="page"`; Attendance expanded to four children. Sidebar changed from 264px to 84px and back with the expected `aria-pressed` state. It displayed at 1024px and was hidden at 1023px and 390px. No employee links or mobile navigation trigger appeared. Simulating the future monthly-report client pathname updated the header title and active submenu item; that route itself remains unimplemented.
- Static search of `apps/admin-web/src` found no legacy auth, API client, employee navigation, PWA, notification, or mobile drawer imports. Temporary browser verification files were removed after the check.

## Phase 2: admin authentication foundation

- Added Next Route Handlers for `POST /api/auth/request-otp`, `POST /api/auth/verify-otp`, `POST /api/auth/refresh`, `POST /api/auth/logout`, and `GET /api/auth/me`. Only `applicationType: "admin"` is accepted for OTP requests and verification. Responses use the agreed `{success,message,data,timestamp}` envelope and `Cache-Control: no-store`; error `data` contains `code`, `path`, and `details`.
- Added an admin-only email/OTP login card using the committed frontend baseline's PeopleFlow brand and visual language. The admin header now has a sign-out control. The existing shell, sidebar, and dashboard placeholder were retained.
- Admin eligibility comes from `users.normalizedEmail`, `role=ADMIN`, and `status=ACTIVE`. Emails are normalized with Java `strip` whitespace behavior and lowercase conversion, with a 254-character limit. Unknown, employee, and inactive accounts receive the same request-OTP acknowledgement. No account is created.
- New six-digit codes use cryptographic randomness and a versioned HMAC-SHA256 hash bound to the Mongo challenge ID, normalized email, admin scope, and code. Challenge documents use only the existing `otp_verifications` fields. They are pending until SMTP accepts delivery, expire after five minutes, enforce a 60-second cooldown and five attempts, and are consumed with a conditional atomic update. SMTP failure leaves a challenge unusable. Java OTP hashes are left untouched while Java authentication remains active.
- Admin sessions use opaque random `hrms1.admin.*` tokens; only SHA-256 token hashes are stored in the existing `refresh_tokens` fields. A Secure, HttpOnly, SameSite=Lax, host-only `__Host-hrms_admin` cookie carries the raw token. The `/admin` server layout validates the current account before rendering. Refresh rotates a token in a Mongo transaction within its fixed 30-day lifetime; immediate reuse is rejected, and reuse after 30 seconds revokes the family. Logout revokes the family and clears the cookie. The login page redirects authenticated admins to the dashboard. Mutating auth handlers require the configured trusted Origin and reject cross-site Fetch Metadata.
- Startup checks require the legacy unique user email and normalized email indexes; the OTP unique active, email/createdAt, and expiry TTL indexes; and the refresh-token unique hash, family/revocation, and expiry TTL indexes. The app never creates indexes or collections. Only server-side `MONGODB_*`, `OTP_HASH_SECRET`, `SMTP_*`, and `AUTH_ALLOWED_ORIGIN` settings are used; `apps/admin-web/.env.example` contains placeholders.
- Added Vitest HTTP/layout tests and a MongoDB replica-set test suite with fixtures for eligibility, OTP expiry/attempts/cooldown/races/SMTP failure, session rotation/reuse/logout, and index compatibility. The suite is isolated from production data.

### Phase 2 verification

- `npm run lint --workspace @hrms/admin-web`: passed.
- `npm run typecheck --workspace @hrms/admin-web`: passed.
- `npm run build --workspace @hrms/admin-web`: passed with worker permission. All five auth handlers, `/login`, and `/admin/dashboard` built as dynamic routes. A sandbox-only `spawn EPERM` required the permitted rerun.
- Route and admin layout tests: **9 passed**. They cover generic/no-store responses, wrong app, malformed input, CSRF, safe response data, cookie flags, refresh/logout headers, and unauthenticated/authenticated/invalid page access.
- Initial Mongo replica-set suite attempt: **13 tests were blocked** because `mongodb-memory-server` tried to download a 781 MB Windows MongoDB binary and timed out. Phase 2 completion later resolved this using a temporary local MongoDB server; see below.
- Built server smoke check without credentials: `/admin/dashboard` returned 307 to `/login`; `/login` returned 200; `/api/auth/me` returned 401.

### Phase 2 deployment prerequisites and limits recorded after the initial slice

- Configure `MONGODB_URI`, `MONGODB_DATABASE`, `OTP_HASH_SECRET`, all SMTP settings, and `AUTH_ALLOWED_ORIGIN` on the Next server only. Use a replica set that supports transactions for refresh rotation. Verify the live legacy indexes and representative `users` documents with authorized read-only access before enabling login. No live database, SMTP account, or production deployment was accessed in this phase.
- The existing collection supports durable **per-email** challenge history. Phase 2 completion added managed Vercel Firewall limits for IP and normalized email, with fail-closed code paths. The rules must still be published and tested in the actual Vercel project before the OTP endpoint is exposed publicly; see below.
- Java and Next currently share `otp_verifications`. Next never deactivates a Java-issued active challenge, so an active Java challenge can delay a Next request. Java's `OtpService.issue` also checks the newest challenge's resend cooldown, so a pending Next challenge can temporarily delay Java OTP issuance for the same email. A concurrent Java request can replace a Next challenge. This coexistence behavior needs staging validation and a coordinated cutover before production use; enabling both login pages for the same account simultaneously is not yet verified safe.
- At the end of the initial slice, end-to-end delivery, real Mongo index compatibility, transactional refresh, browser cookie behavior with HTTPS, and the full Mongo fixture suite were unverified. The local fixture suite and transaction tests were completed in the Phase 2 completion work below; live staging checks remain pending. Java authentication, Brevo/email, and business APIs have not been modified.

## Phase 2 completion: rate limits, integration tests, and security review

### Implemented and verified locally

- Added `@vercel/firewall` SDK checks to both admin OTP endpoints. IP requests use only Vercel's overwritten `x-real-ip` and `x-forwarded-for` headers after they agree and parse as one IP; the SDK receives a configured Host rather than a caller-supplied Host. A normalized email is keyed with HMAC-SHA256 before it reaches the Firewall, including unknown accounts. The code accepts only Vercel runtime metadata or an explicitly configured development Firewall host, and fails closed on a missing rule, unavailable Firewall, absent trusted IP, or missing secret. No in-memory limiter or new Mongo collection was added. This follows the managed edge option in `AUTHENTICATION_MIGRATION_PLAN.md`. [Vercel request headers](https://vercel.com/docs/headers/request-headers) document ingress header overwriting; [the Firewall SDK](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk) documents custom keys and rules.
- Rechecked Java source in the read-only `server/` checkout. `OtpVerification.java` declares `normalizedEmail`, `otpHash`, `expiresAt` TTL, `attempts`, `active`, `consumedAt`, `createdAt`, `resendAllowedAt`, a unique active-email partial index, and an email/createdAt index. `OtpService.java` writes inactive pending OTPs, applies latest-document cooldown, consumes any active OTP on new issuance, and atomically consumes a correct OTP. Its hash is legacy Base64 HMAC of `email:otp`; the Next `pf1:` hash is intentionally incompatible. `RefreshToken.java` declares the fields and indexes used by Next; `RefreshTokenService.java` stores a SHA-256 hash, rotates in a transaction, and uses a 30-second grace for stale refresh requests. `EmailNormalizer.java` uses `strip().toLowerCase(Locale.ROOT)`. The new code changes none of these Java files.
- Corrected the fifth wrong OTP attempt to read MongoDB's **post-update** document, so it now returns 429 and deactivates the challenge. Added expiry/hash predicates to that atomic attempt update. SMTP failure now clears its cooldown, avoiding a needless Java-login delay after failed Next email delivery. Immediate stale refresh reuse is denied without invalidating a second tab's valid session; reuse after 30 seconds revokes the family. Server error logs now record only an exception class, not a message that might contain connection credentials.
- Prevented another automatic 781 MB test download: the integration suite now accepts only `PEOPLEFLOW_TEST_MONGO_URI` targeting `127.0.0.1:27119` or an installed `MONGOMS_SYSTEM_BINARY`. It uses a randomized dedicated test database. `test:unit` runs without MongoDB; `test:integration` runs the Mongo suite. No production URI is accepted by the test harness.
- Used MongoDB's official Ubuntu 8.0.38 server package (about 43 MB), extracted under WSL temporary storage, to run a loopback-only replica set on port 27119. The complete suite passed: **31 tests across four files**, including all original 13 Mongo integration tests. Tests cover account eligibility, SMTP failure, OTP expiry/attempts/replay/concurrent verification, session rotation/reuse/logout/concurrent refresh, role changes, cookie flags, CSRF, rate-limit failure and spoofed headers, and response/log redaction. No live/staging database was accessed.

### Firewall rules required in staging

Publish these three Vercel Firewall **SDK rate-limit ID** rules for the admin deployment; use a Rate Limit action that returns 429, not a log-only action:

| Rule ID in code | Suggested initial key and window | Purpose |
|---|---|---|
| `peopleflow-admin-auth-ip` | Client IP, 20 requests / 300 seconds | Shared budget for request and verify endpoints, including malformed input. |
| `peopleflow-admin-otp-request-email` | SDK supplied keyed email, 1 request / 60 seconds | Cross-instance resend throttle for eligible and unknown emails. Existing Mongo history also caps requests at five per five minutes. |
| `peopleflow-admin-otp-verify-email` | SDK supplied keyed email, 20 requests / 300 seconds | Limits verification traffic even when no challenge exists; a challenge still has five atomic attempts. |

The IDs must match exactly and rules must be published for every relevant preview/production deployment. Confirm the hosting plan supports three SDK rules; if it does not, choose an approved shared limiter before exposing the endpoint. Enable Vercel system environment variables so `VERCEL=1` is present at runtime. Local development may use `AUTH_FIREWALL_HOST_FOR_DEVELOPMENT` with an explicitly configured preview host. [Vercel system variables](https://vercel.com/docs/environment-variables/system-environment-variables) and [Firewall rule configuration](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting-sdk) are the source for these deployment requirements.

### Remaining staging-only requirements and limitations

- Run the actual admin email → OTP → cookie → dashboard → refresh → logout flow with staging MongoDB, SMTP, HTTPS, and published Firewall rules. Verify the real indexes and account data with authorized read-only access. None of these external services were configured or tested locally.
- Vercel Firewall counters are shared across function instances **within a region**, but Vercel documents that counters are per-region. A multi-region deployment can multiply the effective limit; decide whether single-region operation is sufficient or a global managed limiter is required. Fixed-window rules can also allow requests near a window boundary; the Mongo challenge history and attempt limits remain a second guard. [Vercel rate-limit implementation guidance](https://vercel.com/academy/vercel-firewall/limits-in-code).
- Java and Next share `otp_verifications` while Java authentication remains active. Java's newest-challenge cooldown can temporarily suppress a Java OTP after a Next challenge; Java's `consumeActive` can invalidate a Next OTP during concurrent issuance. Next never consumes a Java OTP. Both login implementations must be tested together in staging and cut over deliberately. The different OTP hash formats prevent cross-verification, but shared challenge state is a known availability conflict.
- The generic request-OTP body does not prove timing indistinguishability: eligible requests wait for SMTP while unknown accounts return sooner. The rate limits reduce repeated probing, but a staging abuse review and an approved asynchronous delivery design would be needed to remove this timing side channel fully.
- The prior statement that the Mongo fixture tests were unverified is superseded by the 31-test local run above. **Phase 2 engineering is locally verified, but Phase 2 is not ready to close as a deployed authentication flow until the staging requirements and Firewall decisions above pass.** Java authentication, Java email, business APIs, and both legacy repositories remain unchanged.

### Final local checks

- `npm run lint --workspace @hrms/admin-web`: passed.
- `npm run typecheck --workspace @hrms/admin-web`: passed.
- PowerShell: `$env:PEOPLEFLOW_TEST_MONGO_URI='mongodb://127.0.0.1:27119/?directConnection=true'; npm run test --workspace @hrms/admin-web`: **31 passed**, including the original 13 MongoDB integration tests.
- `npm run build --workspace @hrms/admin-web`: passed; all five auth handlers, `/login`, and protected admin routes compiled as dynamic routes.
- `git diff --check`: passed. The temporary WSL MongoDB server was stopped and port 27119 was closed after testing. No production database, deployment, SMTP service, or live Firewall was used.

## Phase 3: authenticated admin business gateway and trusted Java identity

### Implemented in the new project

- Copied the committed legacy Java 21/Spring Boot source at `8cc3e8da8965eeca3d67fc1c652c22bad8e74548` into `services/business-api/` as the starting business service. The separate `HRMS-Server` checkout was not edited. Existing controllers, DTOs, MongoDB models, attendance/geofence, leave, payroll, reporting, audit, notification persistence, Java OTP/JWT/login, and Brevo email code remain present. The copied service is not deployed.
- Added the dynamic Next Route Handler `/api/v1/[...path]` for GET, POST, PUT, PATCH, and DELETE. Its exact method/path allowlist contains **72 admin controller mappings**, including five named CSV report types and the XLSX attendance report. DELETE has no enabled route because no admin controller exposes it. Employee routes, Java auth routes, unknown paths, unsupported methods, and unreviewed report types are denied. The list is in `apps/admin-web/src/lib/gateway/allowlist.ts`; new Java endpoints require an explicit addition to this list.
- The gateway requires the existing HttpOnly admin cookie and calls `AdminAuthService.validate`, which re-reads the current MongoDB `users` record and checks `ACTIVE`/`ADMIN`. Mutations require the existing trusted Origin/Fetch Metadata CSRF check. It rejects inbound `Authorization` and `X-HRMS-Internal-*`, constructs a fresh header set, and forwards only selected content negotiation headers plus server-derived user ID, `admin` application, and the shared secret. Query strings, JSON bytes, Java status/envelope, CSV/XLSX bytes, content type, content disposition, ETag, and range headers are preserved. Upstream errors return a generic 502 without credentials or exception text.
- Added a separate, higher-priority Spring Security chain for `/api/v1/admin/**`. Its filter checks exactly one copy of each internal header, rejects unexpected internal headers and Authorization, compares the secret with `MessageDigest.isEqual`, reloads `users` by ID, checks status/role, and installs the existing `AuthPrincipal` with `ROLE_ADMIN`. Existing `@AuthenticationPrincipal`, `@PreAuthorize`, ownership and `AuditService` actor ID behavior therefore continue. The filter includes reciprocal active employee/user linkage checks for a later phase, but the route policy **rejects employee gateway application requests** now. The second Java security chain still serves legacy authentication and employee JWT routes. Direct JWT access to admin business routes in this new service is denied; the original legacy deployment remains untouched.
- Added server-only `INTERNAL_JAVA_API_URL` and `INTERNAL_API_SHARED_SECRET` placeholders to the Next environment example, and the same secret placeholder to the Java example. Production upstream URLs must be HTTPS. A loopback HTTP exception exists only outside production for local tests. Java fails startup if the secret is absent or shorter than 32 characters. No new collection, index, or dependency was introduced.

### Local verification

- Next lint: passed. Next TypeScript typecheck: passed. Next unit tests: **24 passed**, including eight gateway tests for allowlist, forged headers, session/role/status changes, CSRF, body/query forwarding, binary responses, unsafe upstream configuration, upstream errors and redaction. Next production build: passed; `/api/v1/[...path]` is dynamic. The sandbox denied child-process startup for Vitest and the first build (`spawn EPERM`); permitted runs passed.
- Java filter unit tests and Spring MockMvc security integration tests: passed. The full Maven test suite finished with **172 tests, 0 failures, 0 errors, 16 skipped**. The skipped cases are seven Testcontainers MongoDB suites because Docker is not installed. `mvn -DskipTests package`: passed using Java 21 and cached Maven dependencies. Existing employee JWT and Java auth endpoint checks passed; admin business tests were updated to use gateway identity headers.
- The 13 existing Next MongoDB auth integration tests were **not rerun** in Phase 3: the dedicated test replica set on port 27119 and prior temporary MongoDB binary are absent. They passed in Phase 2, and the Phase 3 gateway does not modify authentication persistence. No production, staging or live MongoDB was used. `git diff --check` is required at final review.

### Deployment prerequisites, limitations and next steps

- Configure the identical high-entropy shared secret on Next and Java, the HTTPS internal Java URL on Next, and existing Mongo/session/SMTP/Firewall settings. Keep the secret out of all browser/Expo bundles. Restrict Java ingress to the gateway where hosting permits; if private ingress is unavailable, use an explicit network/front-door restriction before exposure. Rotate the shared secret through a coordinated deployment. The shared-secret protocol is **not request-bound or replay-resistant**: anyone who obtains it can impersonate a user while it remains valid.
- Verify the gateway against staging Java with representative active/inactive/admin/employee records, real Mongo indexes, request/response envelopes, binary downloads, actor audit entries, employee ownership, error cases, and HTTPS/network restrictions. Validate Phase 2 OTP/SMTP/cookie/Firewall and Java coexistence separately. The current admin UI contains only the migrated shell and dashboard placeholder, so real admin workflows cannot yet be browser-tested end to end.
- Existing Java login/JWT/OTP and Brevo/email remain in the new service for now. Do not deploy this copy as a drop-in replacement for an old admin JWT client: direct admin business JWT access now requires the gateway. Coordinate the old client cutover and verify staging before changing any existing Java deployment. Employee gateway and Expo routes stay disabled.
- Before Java authentication or email is removed: complete staging validation and admin screen migration, implement and test the Expo/employee gateway and reciprocal ownership path, prove all old clients have moved, approve cutover, then remove Java auth/email in a separate phase. No Java auth/email removal was performed here.

## Deployment readiness audit: Vercel + Render (no deployment)

- Created `docs/DEPLOYMENT_GUIDE.md` with exact Vercel/Render roots, Docker context, environment variables, database/index and network requirements, deployment order, smoke tests, and troubleshooting. The root npm workspace admin build works. `apps/admin-web` does not currently import `packages/contracts` or other outside-root source, and no `NEXT_PUBLIC_*` variable contains secrets. Vercel's outside-root source setting is not needed for the current source graph.
- Verified the gateway takes `INTERNAL_JAVA_API_URL` and `INTERNAL_API_SHARED_SECRET` only from Next server environment, requires HTTPS in production, derives the actor from the validated/current MongoDB admin account, and rejects client identity/Authorization headers. Java compares the same secret, reloads the user and enforces active admin role; employee gateway routes remain disabled. Render must use its public HTTPS web-service origin for this cross-provider call; Render private networking is not available to Vercel.
- Adjusted the **new** Java service only: the production Spring profile now requires an explicit `MONGODB_DATABASE`, binds `0.0.0.0`, and suppresses the Mongo driver client-settings INFO log. The Dockerfile default port/exposure is Render's 10000 while still honoring runtime `PORT`. Generic HTTP errors and selected scheduled/attendance/email failures now log exception class without stack text, and request IDs are limited to a safe character set. Business responses, calculations, existing auth/JWT/OTP, and Brevo/email were not removed or changed. The Java `.env.example` is labeled local-only and uses the same development database name as the admin example.
- **Local checks:** `npm run lint:admin`, `npm run typecheck:admin`, and `npm run build:admin` passed from the monorepo root; the first sandboxed build hit `spawn EPERM`, and the permitted rerun passed. `mvn -o -q test` completed with **172 tests, 0 failures, 0 errors, 16 skipped** (Docker-backed Mongo suites); `mvn -o -q -DskipTests package` passed with Java 21. Docker CLI is unavailable, so no Docker image build was run. No Render, Vercel, Atlas, SMTP, Firewall, or production service was contacted.
- **Ready locally:** workspace/admin compilation, Java JAR compilation, gateway/header boundary source checks, Dockerfile path design. **Requires configuration:** Vercel/Render environment variables, `SPRING_PROFILES_ACTIVE=prod`, published Vercel Firewall rules, same environment database name and shared secret, Atlas connectivity, and Render health path `/actuator/health`. **Requires a deployment architecture decision:** a Render web service is public by default; web-service inbound IP rules require a qualifying Render plan, and Vercel static egress requires a qualifying Vercel plan. If those are unavailable, an equivalent authenticated front door must be approved and validated before public business API exposure. **Not verified:** Docker image build, real staging DB/indexes, Render port/health behavior, actual Vercel-to-Render traffic, SMTP/OTP flow, and production log behavior. The admin UI remains a shell/placeholder and Expo is not implemented.
