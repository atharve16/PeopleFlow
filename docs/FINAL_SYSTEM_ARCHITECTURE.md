# HRMS Phase 0.5 — final integration architecture

**Status:** final agreed design for approval; no implementation or database migration. Read with `AUTH_IDENTITY_CONTRACT.md`, `JAVA_AUTH_REMOVAL_MAP.md`, and `EMAIL_REMOVAL_IMPACT.md`. These documents supersede earlier Phase 0/0.5 proposals for signed gateway assertions, nonce storage, and migration of Java's business notification emails. Verified source evidence is the local, read-only `client/` checkout of `atharve16/HRMS` (`e667dd8`, with existing working-tree edits) and `server/` checkout of `atharve16/HRMS-Server` (`8cc3e8d`). No live database or deployment secrets were accessed.

## System boundaries

```mermaid
flowchart LR
  W[Admin browser] -->|same-origin cookie| N[Next.js admin web + Route Handlers]
  M[Expo employee app] -->|TLS bearer + refresh| N
  N -->|account lookup; OTP; sessions| DB[(Existing MongoDB users, employees, otp_verifications, refresh_tokens)]
  N -->|Nodemailer SMTP: OTP only| SMTP[SMTP server]
  N -->|shared secret + trusted actor headers over HTTPS| J[Java business API]
  J -->|verify server secret; business data| DB
```

Next owns end-user authentication, application eligibility, OTP, SMTP OTP delivery, sessions, refresh, logout, and the public business API gateway. Java owns existing business calculations and persistence. It verifies a server-to-server shared secret and derives a trusted actor for existing ownership and audit logic; it does not authenticate end users or issue user JWTs. The browser and Expo never receive the shared secret, MongoDB credentials or SMTP credentials.

The new project structure remains `apps/admin-web` (Next Route Handlers and admin UI), `apps/employee-mobile` (Expo), `services/business-api` (Java), `packages/contracts` (portable DTO/schema code), and optional `packages/api-client` (transport-neutral contracts). No new user/account collection is needed. Existing `users` and `employees` remain the source of identity; see the precise mapping in `AUTH_IDENTITY_CONTRACT.md`.

## Public and internal routes

Exact **new Next** Route Handlers proposed under `apps/admin-web/src/app/`:

| File | Method/path | Purpose |
|---|---|---|
| `api/auth/request-otp/route.ts` | `POST /api/auth/request-otp` | Eligibility, durable OTP challenge, Nodemailer. |
| `api/auth/verify-otp/route.ts` | `POST /api/auth/verify-otp` | One-use OTP check and scoped session issue. |
| `api/auth/refresh/route.ts` | `POST /api/auth/refresh` | Session renewal/rotation. |
| `api/auth/logout/route.ts` | `POST /api/auth/logout` | Family revocation and cookie clearing. |
| `api/auth/me/route.ts` | `GET /api/auth/me` | Current safe account identity. |
| `api/v1/[...path]/route.ts` | Existing business `GET/POST/PUT/PATCH/DELETE /api/v1/**` | Explicit allowlisted gateway, preserving Java path/query/body and JSON or binary response. `/api/v1/auth/**` must be rejected here. |

The gateway must match method **and** path against the actual Java controller inventory, not forward an arbitrary URL. It binds each path to `admin` or `employee` application scope, validates the session and current account state, strips client-supplied identity/secret headers and `Authorization`, then forwards actor data derived only from that session. Admin business routes accept **only** the admin cookie; employee business routes accept **only** the Next-issued employee Bearer token. Never accept one credential type as a fallback for the other application. Do not retain `client/next.config.ts`'s blanket rewrite or public `NEXT_PUBLIC_API_URL` bypass. Browser routes under `/admin/**` get a server-side admin session check; Expo contains no admin page or login. The employee app connects to the same Next API origin over TLS, with its own eligible session.

Preserve existing Java business routes and DTOs from `server/src/main/java/com/hrms/*/controller/*Controller.java` and `client/src/features/*/services/*-service.ts`: `/api/v1/admin/**` for admin operations; `/api/v1/employees/me`, `/attendance/**`, `/leaves/**`, `/holidays/**`, `/payroll/me/**`, `/notifications/**` for employee operations. Preserve `{success,message,data,timestamp}` success and `ApiError {code,path,details}` error envelopes (`server/src/main/java/com/hrms/common/responses/{ApiResponse,ApiError}.java`); preserve CSV and XLSX content types and status/headers for `reports/*Controller.java`. The detailed existing route lists and UI migration locations remain in `ADMIN_WEB_MIGRATION_MAP.md` and `EMPLOYEE_EXPO_MIGRATION_MAP.md`.

## Sessions and application separation

Next looks up `users.normalizedEmail` and checks `users.status=ACTIVE`, exact `users.role`, and, for employees, reciprocal `employees.userId`/`users.employeeId` linkage plus `employees.employmentStatus=ACTIVE`. The server selects eligibility from stored data; a caller's `applicationType` is only the requested destination. Verify again before OTP consume, on refresh, and on gateway access. A role change, status change, broken linkage or app mismatch denies access even with a previously issued credential.

Admin browser: secure, HttpOnly, host-only, SameSite=Lax session cookie, server-side lookup on every protected request; CSRF Origin check on state-changing routes. Expo: a short-lived access credential held in memory and a rotating, opaque refresh credential in the operating system secure store, with refresh sent in the request body or dedicated header, never a URL. Both session kinds are scoped to the application at issuance. The existing Mongo `refresh_tokens` document shape can back renewal and revocation, subject to checking its production data/indexes; `otp_verifications` can back challenges. See `AUTH_IDENTITY_CONTRACT.md` for the storage and contract details. There is no in-memory OTP or session authority.

## Server-to-server identity boundary

After authenticating the caller, Next strips any incoming `X-HRMS-Internal-*` headers and client `Authorization`, then sends `X-HRMS-Internal-Secret`, `X-HRMS-Internal-User-Id`, and `X-HRMS-Internal-Application` over HTTPS to Java. The application value is `admin` or `employee` and comes from the validated session, never the request body. Java compares the secret in constant time with its server environment variable, validates the header shape, and constructs the existing actor identity from the trusted user ID. To avoid accepting a mismatched or deactivated user, Java looks up the current `users` document and, for employee requests, the reciprocal active `employees` record. Java accepts no client-supplied employee ID. Its ingress policy rejects wrong-application routes and all missing/invalid secrets before controller dispatch. `JAVA_AUTH_REMOVAL_MAP.md` specifies exact headers and source integration.

The shared secret authenticates the **calling server**, but it does not bind a request cryptographically to its method, body, actor, or time and does not prevent replay if the secret and headers are captured. Therefore use TLS, prefer private ingress, restrict Java network access to the Next gateway wherever hosting permits, rotate the secret after exposure, and never log it. The current frontend fallback points at a public Render URL (`client/next.config.ts`); private Vercel-to-Java connectivity is unverified. If Java must remain publicly reachable, its filter must reject every sensitive call without the correct secret, with edge access controls where available. Do not represent this arrangement as replay-resistant. No nonce collection, signed assertion or new identity service is part of this architecture.

## Deployment and secrets

| Runtime | Required configuration (names proposed) |
|---|---|
| Next server only | `MONGODB_URI`, `MONGODB_DATABASE` (least-privilege access to existing identity/session collections), `OTP_HASH_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `INTERNAL_JAVA_API_URL`, `INTERNAL_API_SHARED_SECRET`, `EXPO_ACCESS_TOKEN_SECRET`, public base URL/allowed origin. Configure OTP/session TTL and rate-limit limits server-side. |
| Java server only | Existing `MONGODB_URI`, `MONGODB_DATABASE`, business/time/attendance settings; the same `INTERNAL_API_SHARED_SECRET`. Remove `BREVO_*`, Java OTP/JWT/cookie/mail and `INITIAL_ADMIN_EMAIL` settings **only after** replacement bootstrap and cutover. |
| Browser / Expo build | Next public API origin only (Expo); no Mongo, SMTP or internal shared secret. |

Production prerequisites: Mongo reachability from Next, Mongo atomic operations/transactions for existing OTP and session documents, Java shared-secret enforcement on every sensitive route, private or restricted Java ingress where available, SMTP access from Vercel, secure secret distribution/rotation, and a stable public API domain for Expo. Verify these against the actual hosting plan. No new Mongo collection or index is proposed for gateway identity communication.

## Implementation sequence and approval gates

1. Validate redacted production `users`/`employees` linkage, current indexes, Render/Vercel network options and SMTP delivery; freeze API origin and shared-secret handling. No migration yet.
2. Build Next identity lookup, OTP challenge and SMTP OTP, then browser/Expo session contracts with test fixtures. Keep Java legacy auth working during this stage.
3. Build explicit Next gateway and Java shared-secret verifier/actor adapter; test denial of direct, header-spoofed and wrong-app requests before removing Java JWT/RBAC code. Review the documented replay trade-off in deployment.
4. Port admin and employee UIs without redesign; preserve business service methods, DTOs and native location behavior. Test real web and Expo flows.
5. Remove Java OTP/login/JWT/session/Brevo code. Remove holiday and leave **email side effects only** as already directed and detailed in `EMAIL_REMOVAL_IMPACT.md`; keep in-app notifications. Replace initial-admin bootstrap operationally without inventing new accounts. Cut over and retire old token paths with a rollback plan.

**Stop before implementation.** Approval is required for Phase 1. Any database change requires separate approval. The already agreed loss of holiday/leave notification emails must be reflected in release notes and regression checks before cutover.
