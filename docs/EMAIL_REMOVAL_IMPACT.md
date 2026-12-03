# Email removal impact and decision record

**Status:** final agreed impact assessment; no source edits. This document supersedes the earlier Phase 0 suggestion to replace Java's holiday/leave emails with another provider. The final architecture removes **all Java email and Brevo dependencies** and does not move non-OTP notification emails to Next.js. Next.js Nodemailer SMTP is for **authentication OTP only**. No Java SMTP configuration or mail dependency was found in `server/pom.xml` or the checked-in runtime configuration; the current Java sender uses Brevo over Spring `RestClient`. Remove any deployment-only Java mail settings if discovered during implementation.

## Verified call graph and current behavior

| Event | Exact legacy source path under `server/src/main/java/com/hrms/` | Today | After proposed removal |
|---|---|---|---|
| Login OTP | `auth/controller/AuthController.java` → `auth/service/AuthenticationService.java` → `auth/service/OtpService.java` → `auth/service/OtpEmailService.java` → `email/BrevoEmailClient.java` | HTML six-digit code sent via Brevo after Mongo challenge reservation. | Next Route Handler sends OTP through Nodemailer SMTP. Java endpoint and email path removed. Login remains available. |
| Holiday **created/declared** | `holiday/service/HolidayService.java` → `notification/service/NotificationService.java` (`holidayDeclared`) → `NotificationEmailService.java` → `BrevoEmailClient.java` | In-app notification documents are saved for active recipients; after commit, a text holiday announcement email is attempted for each recipient. | In-app notifications still saved. **No holiday email is sent.** Holiday create API/result remains. |
| Holiday updated/deactivated | `NotificationService.java` (`holidayUpdated`, `holidayDeactivated`) | In-app notifications saved; no email call found. | In-app behavior retained. |
| Leave approved/rejected | `leave/service/LeaveService.java` → `NotificationService.java` (`leaveApproved`/`leaveRejected` → `leaveDecision`) → `NotificationEmailService.java` → `BrevoEmailClient.java` | In-app notification saved for active employee; after commit, text approval/rejection email attempted. | In-app notification still saved. **No leave decision email is sent.** Leave review API/result remains. |

`NotificationService` performs email after transaction commit when a transaction exists, and swallows/logs delivery failures; the in-app notification is persisted independently. Its holiday recipient selection excludes the acting user and requires `employees.employmentStatus=ACTIVE`. Its leave decision notification likewise requires an active employee. Preserve these recipient and persistence rules. `NotificationController.java` exposes employee list, unread count, `PATCH /notifications/{notificationId}/read`, and `PATCH /notifications/read-all`; none require Brevo.

The user-visible change is **loss of existing holiday announcement and leave decision emails**. The final architecture explicitly requires this change while preserving in-app notifications. Record it in release notes and regression checks. There is no substitute email, push notification, or new feature in this phase. The in-app notification inbox remains the delivery channel for those business events.

## Exact Java removal/edit list

- Remove `auth/service/OtpEmailService.java` with the Java OTP/login stack after Next OTP works.
- Remove `notification/service/NotificationEmailService.java` and `email/BrevoConfiguration.java`, `BrevoEmailClient.java`, `BrevoEmailException.java`, `BrevoEmailMessage.java`, `BrevoProperties.java`.
- Edit `notification/service/NotificationService.java`: remove `NotificationEmailService` field/constructor injection and the after-commit email callbacks in `holidayDeclared` and `leaveDecision`. Keep the in-app `saveHolidayNotifications`, `notifications.save`, `activeRecipients`, and all list/read methods. If no other code uses `afterCommit`/`runSafely`, remove those helpers/imports after review.
- Edit `config/AuthProperties.java` to remove Java OTP mail sender configuration only after all other uses are checked. Edit `server/src/main/resources/application.yml`, `application-dev.yml`, `application-prod.yml` and deployment environment to remove `brevo.api.*`, `BREVO_*`, `app.auth.mail.*`, `MAIL_FROM`, `MAIL_FROM_NAME` as applicable. Do not delete shared `spring-boot-starter-web`: Brevo uses Spring `RestClient`, and `server/pom.xml` has no separate Brevo SDK dependency.
- Update `server/src/test/java/com/hrms/email/BrevoEmailClientTest.java`, `notification/NotificationEmailServiceTest.java`, `notification/NotificationServiceTest.java`, `auth/service/OtpServiceTest.java`, `auth/service/OtpSecurityTest.java` and relevant integration tests. Remove tests of retired code only after tests prove in-app notifications and Next OTP still work.

## Next SMTP scope

Only `POST /api/auth/request-otp` sends email, using Nodemailer and server-only `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`. `POST /api/auth/verify-otp` never emails. Do not add a holiday/leave email endpoint, message queue, SMTP hook, or client-triggered email path as part of this design. If business notification emails are later desired, that is a separate product decision and phase.

## Verification and acceptance

1. Before cutover, confirm the implementation matches the already agreed email removal and keeps in-app notification delivery. This task authorizes no database migration or new notification channel.
2. Test successful and failed Next SMTP OTP sends, no OTP in API responses/logs, expiry/retry behavior and wrong-app eligibility.
3. Test holiday create/update/deactivate and leave approve/reject still save the same in-app notification type, title, message, recipient and reference ID; verify list/unread/read flows and employee ownership. Assert no Java network email client is invoked and no Brevo configuration remains in the new Java service.
4. Preserve holiday/leave API contracts and business calculations. Confirm removal of email callbacks does not alter transaction outcomes or create failures.

No legacy repository was changed. The only pending decision here is acceptance of discontinued holiday/leave emails; the technical removal is otherwise scoped and reviewable.

## Implementation update (2026-12-03)

The new Java service now has no email client or sender. It keeps persisted in-app holiday and leave notifications and their existing read APIs. Next Nodemailer SMTP sends login OTP for the implemented admin authentication flow. Employee authentication and staging delivery remain pending. Historical references above describe the legacy source and intended removal, not a current Java deployment requirement.
