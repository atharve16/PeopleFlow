# Java business API

This service contains the migrated Java 21/Spring Boot business controllers, calculations, and MongoDB models. Java login, JWT, OTP delivery, and all business email delivery have been removed from this new project. The legacy checkout is unchanged. Holiday and leave decisions still persist employee in-app notifications.

Every `/api/v1/**` request passes through the gateway authentication filter. It requires one copy each of `X-HRMS-Internal-Secret`, `X-HRMS-Internal-User-Id`, and `X-HRMS-Internal-Application`, reloads the active account, and checks the requested application against the route. Employee identity additionally requires reciprocal active employee linkage. `/api/v1/auth/**` is denied. `/actuator/health` remains public for Render health checks.

Configure the same high-entropy `INTERNAL_API_SHARED_SECRET` on this service and the Next server. Without it the service fails startup. Serve the Render origin over HTTPS and restrict network ingress separately; the shared secret is reusable and provides no network isolation or replay resistance.

Run `mvn test` and `mvn -DskipTests package` with Java 21. Docker-backed MongoDB tests are skipped when Docker is unavailable. Use a separate staging database for deployment checks.
