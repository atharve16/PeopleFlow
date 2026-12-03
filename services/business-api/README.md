# Java business API

This new-project service contains a copy of the committed legacy `HRMS-Server` Java 21/Spring Boot source. The legacy checkout remains read-only. Existing business controllers, calculations, MongoDB models, Java login/JWT/OTP, and Brevo email code are retained during Phase 3.

The new admin business security chain accepts only requests carrying `X-HRMS-Internal-Secret`, `X-HRMS-Internal-User-Id`, and `X-HRMS-Internal-Application: admin`. It reloads `users` and creates the existing `AuthPrincipal`. Employee gateway routing is disabled; legacy employee JWT routes and Java auth endpoints remain in the second security chain. Direct JWT access to admin business routes in this **new** service is denied. The original legacy deployment is unchanged.

Configure the same high-entropy `INTERNAL_API_SHARED_SECRET` in this service and the Next.js server. Without it this service fails startup. Serve the upstream over HTTPS and restrict network access to the Next gateway where the hosting provider permits. The shared secret is reusable and is not a signed or replay-resistant assertion.

Local checks (with Java 21 and Maven): `mvn test` and `mvn -DskipTests package`. MongoDB/Testcontainers tests require Docker; those tests are skipped when Docker is unavailable. Use only local/test MongoDB when exercising database integration tests.
