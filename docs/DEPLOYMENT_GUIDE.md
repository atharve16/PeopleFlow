# PeopleFlow deployment guide (readiness audit)

This guide describes configuration for the **new** monorepo only. It does not authorize a deployment or database change. The legacy repositories and production systems were not accessed. Next owns admin and employee OTP email and sessions; Java has no login, JWT, OTP, or email delivery path. Both application migrations remain incomplete and unverified against deployed staging services.

## Deployment shape and readiness

| Component | Target | Source root | Current state |
| --- | --- | --- | --- |
| Admin website and authenticated gateway | Vercel | `apps/admin-web` | Local lint/typecheck/build pass; external services unverified. |
| Java business API | Render Docker web service | `services/business-api` | Local Maven tests/package pass; Docker image and Render runtime unverified. |
| Employee Android app | Expo/EAS | `apps/employee-mobile` | Screens, secure token client, typecheck, and Android bundle export completed locally; device and staging workflows unverified. |

The Vercel gateway uses the **public HTTPS origin** of the Render web service as `INTERNAL_JAVA_API_URL`. The name “internal” means this URL is known only to the Next server; it is **not** a Render private-network URL. Vercel cannot reach a Render private service through Render's private network. A shared secret authenticates gateway requests but is reusable and not replay-resistant. Restrict Render ingress separately before production use. [Render web services](https://render.com/docs/web-services), [Render inbound IP rules](https://render.com/docs/inbound-ip-rules).

## Vercel dashboard settings

1. Import this monorepo as a Vercel project. Set **Root Directory** to `apps/admin-web`, **Framework Preset** to Next.js, and use the repository's root `package-lock.json`/npm workspaces. Leave the output directory at the framework default. The local equivalent, `npm run build:admin` from the repository root, is part of this audit. Vercel detects the package manager from the root lockfile for monorepos. [Vercel monorepos](https://vercel.com/docs/monorepos).
2. Do not set a blanket rewrite to Render. The Next Route Handler at `/api/v1/[...path]` validates admin cookies or employee access tokens, enforces separate method/path allowlists, and derives the Java actor from the active Mongo session. Browser and Expo code have no Java base URL.
3. `apps/admin-web` currently imports no source from `packages/contracts` or other paths outside its root. **Include Source Files Outside Root Directory** is not needed for today's source graph. Revisit it when the shared contracts package is actually imported; Vercel provides that option in Root Directory settings. [Vercel monorepos FAQ](https://vercel.com/docs/monorepos/monorepo-faq).
4. Set the environment variables below separately for staging/preview and production. `AUTH_ALLOWED_ORIGIN` must equal the exact browser origin for that environment. Avoid sharing a cookie/session database between preview and production. Enable Vercel system environment variables so `VERCEL=1` reaches the auth rate-limit code. Publish the three Firewall SDK rules in `IMPLEMENTATION_STATUS.md` for each exposed environment before enabling OTP. `AUTH_FIREWALL_HOST_FOR_DEVELOPMENT` is for local development only.

| Vercel variable | Purpose |
| --- | --- |
| `MONGODB_URI` | MongoDB connection URI for existing identity, OTP, and session collections; replica set required for refresh transactions. |
| `MONGODB_DATABASE` | Explicit database name for this environment; must match Render's corresponding value. |
| `OTP_HASH_SECRET` | At least 32 random characters; OTP HMAC and keyed rate-limit email. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Login OTP SMTP host, port, and boolean TLS mode. |
| `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Login OTP SMTP credentials and sender. |
| `AUTH_ALLOWED_ORIGIN` | Exact admin website origin used for mutation CSRF checks and Firewall Host pinning. |
| `INTERNAL_JAVA_API_URL` | Render **HTTPS origin only**, with no `/api/v1` path, query, credentials, or fragment. |
| `INTERNAL_API_SHARED_SECRET` | Same at-least-32-character random secret configured on Render; server only. |
| `EXPO_ACCESS_TOKEN_SECRET` | Separate random secret of at least 32 characters; signs short-lived employee access tokens on Next only. |

No `NEXT_PUBLIC_*` variable is used for secrets or the Java URL. Do not add one. `VERCEL` is supplied by Vercel. Admin gateway requests reject client `Authorization`; employee gateway requests require a bearer access token. Both reject client `X-HRMS-Internal-*` headers, derive the user ID from a validated session/current `users` record, and construct new upstream headers. Employee requests also recheck the reciprocal active employee link. The gateway preserves query strings, status/envelopes, JSON, CSV, and XLSX. Production upstream URLs must use HTTPS.

## Employee Expo configuration

Set `EXPO_PUBLIC_API_BASE_URL` to the HTTPS origin of the matching staging Vercel deployment. This is a public URL and must contain no Java URL, database connection string, or internal secret. Next `/api/auth/*` handles employee OTP and rotating refresh credentials; Next `/api/v1/*` handles only the reviewed employee business routes. The refresh credential is stored with Expo SecureStore, and the short-lived access credential stays in memory. Configure `EXPO_ACCESS_TOKEN_SECRET` on the **Next server**, never in Expo.

The Android JavaScript bundle exports locally, but no emulator/device flow, APK build, or staging app authentication has passed. Build an APK only after staging account/index setup, Render ingress rules, Vercel/Render deployment, GPS/geofence device testing, and complete employee workflow checks.

## Render dashboard settings

1. Create a **Docker web service** from this monorepo. Set **Root Directory** to `services/business-api`, **Dockerfile Path** to `Dockerfile`, and **Docker build context** to `.` relative to that root. Do not use the repository root as context: this Dockerfile expects `COPY pom.xml` and `COPY src` from the Java service directory. Render documents that Docker services cannot access files outside their root. [Render monorepos](https://render.com/docs/monorepo-support), [Docker on Render](https://render.com/docs/docker).
2. Do not override the Docker build or start command. The multi-stage image compiles with Maven/Java 21, copies the Spring Boot JAR to a Java 21 runtime image, and runs as a non-root user. Its default `PORT`/`EXPOSE` is 10000; the entrypoint passes Render's runtime `PORT` to Spring, and the production profile explicitly binds `0.0.0.0`. Render's default expected port is 10000. [Render port binding](https://render.com/docs/web-services).
3. Set **Health Check Path** to **`/actuator/health`**. Spring Security explicitly permits it, and Spring Actuator includes dependency health such as MongoDB unless disabled. `/api/v1/system/health` requires gateway headers and is not a public health check. Render expects a 2xx/3xx HTTP health response. [Render health checks](https://render.com/docs/health-checks).
4. Set the production profile and required variables below. The production profile disables automatic MongoDB index creation, requires an explicit database name, and disables OpenAPI UI by default. The Java gateway filter fails startup when its secret is absent/too short.

The Next gateway has a 30-second upstream timeout. If a Render plan idles the Java service, validate its cold-start time in staging or choose an always-running service before relying on this path. Render documents free-service spin-up behavior as a possible 503 cause. [Render deploy troubleshooting](https://render.com/docs/troubleshooting-deploys).

| Render variable | Purpose / requirement |
| --- | --- |
| `SPRING_PROFILES_ACTIVE` | Set to `prod`; otherwise the application defaults to `dev` and may auto-create indexes. |
| `MONGODB_URI` | Explicit MongoDB connection URI for the matching environment. |
| `MONGODB_DATABASE` | Explicit database name; must match Vercel for the same environment. |
| `INTERNAL_API_SHARED_SECRET` | Same random secret as Vercel. |
| `PORT` | Provided by Render; Docker defaults to 10000 if absent. Do not replace with `SERVER_PORT` for this image. |

Optional settings include `OPENAPI_ENABLED` (default false), business time zone/geofence/attendance settings, and `JAVA_OPTS`. Configure login SMTP only on the Next server. Do not reuse production secrets in staging.

### Java startup and logs

- Missing `SPRING_PROFILES_ACTIVE=prod` silently selects `dev`; missing production `MONGODB_URI`/`MONGODB_DATABASE` prevents production configuration from resolving; a missing or short gateway secret prevents startup. A valid-looking Mongo URI does not prove connectivity; `/actuator/health` must be checked after boot.
- The normal request log records method, URI path, status, duration, and a restricted-format request ID, **not** headers, query string, OTP, or the internal secret. Production logging suppresses the Mongo driver's client-settings INFO line. The generic HTTP handler, attendance/leave schedulers, and unexpected attendance check-in errors now log exception class rather than full exception text/stack. Attendance logs still contain employee IDs and user-facing rejection reasons; restrict Render log access and retention. Production log redaction has not been verified against a running Render instance.

## MongoDB safety and network access

Both services must use their own `MONGODB_URI` credentials and the **same `MONGODB_DATABASE` within one environment**. Use a separate staging database or cluster and staging-only users/employee fixtures. Keep production and staging URIs, database names, secrets, and email destinations separate. Do not point previews at production. Next should receive only the collection privileges it actually needs; Java retains business collection access. Confirm transactions are supported for Next session rotation.

The Next auth code checks these existing indexes at runtime and fails closed if they are absent:

| Collection | Index |
| --- | --- |
| `users` | Unique `email`; unique `normalizedEmail`. The Java model also declares sparse unique `employeeId` and `initialAdminMarker`. |
| `otp_verifications` | Unique partial `{normalizedEmail: 1}` where `active: true`; `{normalizedEmail: 1, createdAt: -1}`; TTL `{expiresAt: 1}` with expiry after 0 seconds. |
| `refresh_tokens` | Unique `{tokenHash: 1}`; `{tokenFamilyId: 1, revokedAt: 1}`; TTL `{expiresAt: 1}` with expiry after 0 seconds. |
| `employees` | Java model declares unique `employeeCode`, `userId`, and `email`, plus indexes on `departmentId` and `employmentStatus`. |

The copied Java models also declare these business **uniqueness** constraints; a production index audit must verify their full key, uniqueness, and partial-filter definitions:

| Collection | Unique key / partial filter where declared |
| --- | --- |
| `departments` | `departmentCode`; `normalizedName`. |
| `shifts` | `shiftCode`. |
| `office_locations` | `locationCode`. |
| `attendance_records` | `{employeeId: 1, workDate: 1}`. |
| `attendance_correction_requests` | `{employeeId: 1, attendanceDate: 1, status: 1}` where `status: PENDING`. |
| `leave_requests` | `{employeeId: 1, coveredDates: 1}` where `conflictActive: true`. |
| `leave_balances` | `{employeeId: 1, leaveType: 1, year: 1}`. |
| `leave_period_balances` | `{employeeId: 1, leaveType: 1, period: 1}`. |
| `leave_policies` | `{scope: 1, employeeId: 1, leaveType: 1}`. |
| `leave_ledger_entries` | `{idempotencyKey: 1}` where the key exists. |
| `leave_rollover_records` | `{employeeId: 1, period: 1}`. |
| `salary_structures` | `{employeeId: 1, effectiveFrom: 1}`; `{employeeId: 1}` where `active: true`. |
| `payroll_records` | `{employeeId: 1, payrollMonth: 1, payrollYear: 1}`. |
| `company_holidays` | `{date: 1}` where `active: true`. |

The Java production profile sets `auto-index-creation: false`. Its models additionally declare nonunique query indexes for attendance, leave, payroll, notification and audit history; inspect those annotations in the copied source during the authorized index audit. **No index or collection is created by this deployment guide.** The two applications' actual database names and index state were not verified against any live service.

For Atlas network access, Render documents regional outbound CIDR ranges and shows where to obtain them in its dashboard. Vercel's ordinary serverless outbound IPs are dynamic; static egress or another approved connectivity design is needed for narrow Atlas allowlisting. Do not assume a Vercel-to-Render private network exists. [Render outbound IPs](https://render.com/docs/outbound-ip-addresses), [Render Atlas connection](https://render.com/docs/connect-to-mongodb-atlas), [Vercel Static IPs](https://vercel.com/docs/networking/static-ips), [MongoDB Atlas/Vercel integration](https://www.mongodb.com/docs/atlas/reference/partner-integrations/vercel/).

**Selected ingress design:** Use Vercel Static IPs for the Next gateway and Render inbound IP rules allowing only those configured egress IPs, plus any explicitly approved operations path. The user confirmed these plan capabilities on 2026-12-03. Configure and verify the actual IP addresses and rules in staging before exposing the business API. Render web services are public by default, and a Render private service alone cannot be called from Vercel across providers. The Java gateway filter rejects direct business requests without the secret, but a shared secret does not provide network isolation or replay resistance. [Render inbound IP rules](https://render.com/docs/inbound-ip-rules), [Vercel Static IPs](https://vercel.com/docs/networking/static-ips).

## Order and smoke tests

1. Both local `.env` files now set `MONGODB_DATABASE=stage`, and Java's local `.env` selects `prod`. A read-only connection found no identity or notification collections in `stage`; no indexes or fixtures were created. Prepare the required staging indexes and staging-only accounts under a separately approved database setup, then verify them read-only. Configure Render staging with the selected Static IP/inbound IP rule ingress control. Validate Docker build/start and `/actuator/health` there.
   The configured Vercel URL currently serves `/login` (200) and rejects unauthenticated `/api/auth/me` and admin business requests (401). The configured Render health URL timed out on two read-only attempts, so it is not a verified staging backend. These checks do not show which code version or Mongo database the deployed services use.
2. Configure Vercel preview/staging with its own variables, exact `AUTH_ALLOWED_ORIGIN`, matching database name/shared secret, and published Firewall rules. Build and deploy staging only after the security boundary is ready.
3. From a staging browser: confirm `/admin/dashboard` redirects anonymous visitors to `/login`; request/verify an OTP for a designated staging admin; confirm Secure/HttpOnly/SameSite=Lax cookie; confirm `/api/auth/me`, dashboard, refresh rotation, and logout. Check wrong-role/inactive accounts and CSRF rejection. Exercise an allowlisted gateway route with a staging admin; verify Java actor/audit ID, query preservation, JSON errors, and CSV/XLSX downloads when corresponding UI/API fixtures are available. A direct Java admin request without valid gateway headers must be rejected. Confirm non-admin and unknown gateway routes are denied.
4. Review Render and Vercel logs for secret/OTP leakage, network failures, rate-limit behavior, and startup errors. Verify `/actuator/health` reports DOWN if staging MongoDB is unavailable. Confirm staging data and email destinations never point to production.
5. Complete the admin and employee applications and validate staging before requesting a separate production deployment decision.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Vercel build cannot resolve a workspace or lockfile | Root Directory `apps/admin-web`, root npm lockfile/workspaces, framework preset; enable outside-root source access only if shared code is later imported. |
| Render Docker `COPY pom.xml` or `COPY src` fails | Root Directory and Docker context must both resolve to `services/business-api`; Dockerfile Path is `Dockerfile` relative to that root. |
| Render never becomes healthy | `SPRING_PROFILES_ACTIVE=prod`, required variables, `PORT` binding, `/actuator/health` status, Mongo network/access list, and replica-set connectivity. |
| OTP endpoint returns 503/429 | Exact Origin, Vercel system variables, trusted forwarded-IP metadata, published Firewall SDK rule IDs/actions, SMTP and Mongo connectivity. |
| Gateway returns 502 | HTTPS Render origin (no path), Render health/reachability, matching shared secret, Render ingress rule, and timeout; avoid printing secrets while diagnosing. |
| Java admin API returns 401/403 | Confirm gateway allowlist, admin session/current `users` role/status, matching secret, and `X-HRMS-Internal-Application: admin`; direct browser calls are intentionally rejected. |
| Next auth reports missing indexes | Compare existing index definitions with the table above; do not enable automatic production index creation or run a migration without approval. |
