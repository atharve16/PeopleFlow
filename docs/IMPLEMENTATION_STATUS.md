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
- Complete the admin authentication deployment checks and MongoDB integration test run described below. Employee authentication and the protected business API gateway remain future phases.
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
- Admin sessions use opaque random `hrms1.admin.*` tokens; only SHA-256 token hashes are stored in the existing `refresh_tokens` fields. A Secure, HttpOnly, SameSite=Lax, host-only `__Host-hrms_admin` cookie carries the raw token. The `/admin` server layout validates the current account before rendering. Refresh rotates a token in a Mongo transaction within its fixed 30-day lifetime; reuse of a rotated token revokes the family. Logout revokes the family and clears the cookie. The login page redirects authenticated admins to the dashboard. Mutating auth handlers require the configured trusted Origin and reject cross-site Fetch Metadata.
- Startup checks require the legacy unique `users.normalizedEmail`, unique active `otp_verifications.normalizedEmail`, and unique `refresh_tokens.tokenHash` indexes. The app never creates indexes or collections. Only server-side `MONGODB_*`, `OTP_HASH_SECRET`, `SMTP_*`, and `AUTH_ALLOWED_ORIGIN` settings are used; `apps/admin-web/.env.example` contains placeholders.
- Added Vitest HTTP/layout tests and a MongoDB replica-set test suite with fixtures for eligibility, OTP expiry/attempts/cooldown/races/SMTP failure, session rotation/reuse/logout, and index compatibility. The suite is isolated from production data.

### Phase 2 verification

- `npm run lint --workspace @hrms/admin-web`: passed.
- `npm run typecheck --workspace @hrms/admin-web`: passed.
- `npm run build --workspace @hrms/admin-web`: passed with worker permission. All five auth handlers, `/login`, and `/admin/dashboard` built as dynamic routes. A sandbox-only `spawn EPERM` required the permitted rerun.
- Route and admin layout tests: **9 passed**. They cover generic/no-store responses, wrong app, malformed input, CSRF, safe response data, cookie flags, refresh/logout headers, and unauthenticated/authenticated/invalid page access.
- Mongo replica-set suite: **13 tests written but not executed successfully here**. `mongodb-memory-server` attempted to download its Windows MongoDB 8.2.6 test binary (781 MB); only about 61 MB downloaded before its 120-second setup timeout. No local MongoDB service was available on port 27017. Rerun the full suite where a local test binary is installed or download access is sufficient. Do not point it at production.
- Built server smoke check without credentials: `/admin/dashboard` returned 307 to `/login`; `/login` returned 200; `/api/auth/me` returned 401.

### Phase 2 deployment prerequisites and limits

- Configure `MONGODB_URI`, `MONGODB_DATABASE`, `OTP_HASH_SECRET`, all SMTP settings, and `AUTH_ALLOWED_ORIGIN` on the Next server only. Use a replica set that supports transactions for refresh rotation. Verify the live legacy indexes and representative `users` documents with authorized read-only access before enabling login. No live database, SMTP account, or production deployment was accessed in this phase.
- The existing collection supports durable **per-email** cooldown and challenge-history limits. A durable **per-IP** rate limit still requires a managed edge capability or another approved design; no in-memory Vercel map or new Mongo collection was added. Do not expose the OTP endpoint publicly until that deployment control and its test are in place.
- Java and Next currently share `otp_verifications`. Next never deactivates a Java-issued active challenge, so an active Java challenge can delay a Next request. Java's `OtpService.issue` also checks the newest challenge's resend cooldown, so a pending Next challenge can temporarily delay Java OTP issuance for the same email. A concurrent Java request can replace a Next challenge. This coexistence behavior needs staging validation and a coordinated cutover before production use; enabling both login pages for the same account simultaneously is not yet verified safe.
- End-to-end delivery, real Mongo index compatibility, transactional refresh, browser cookie behavior with HTTPS, and full Mongo fixture tests remain unverified in this environment. Java authentication, Brevo/email, and business APIs have not been modified.
