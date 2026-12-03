# PeopleFlow

PeopleFlow is the new HRMS monorepo. The sibling legacy repositories are read-only references. Do not edit them or commit or push changes from this project.

| Directory | Responsibility | Current status |
| --- | --- | --- |
| `apps/admin-web` | Next.js admin UI, OTP authentication, SMTP login email, sessions, and business gateway | Admin and employee auth/gateway implemented locally; several admin workflows migrated; others pending |
| `services/business-api` | Java 21 Spring Boot business logic and MongoDB persistence | Gateway identity enforced; Java auth and email removed; local production-profile health verified against `stage` |
| `apps/employee-mobile` | React Native Expo employee application | Employee screens and Next API client implemented locally; Android bundle exported; staging/device testing pending |
| `packages/contracts` | Shared contracts | Reserved |

MongoDB remains the shared database. Next owns authentication and sends login OTP through Nodemailer SMTP. Java accepts only gateway identity headers with the shared server secret and sends no email. Java retains in-app holiday and leave notifications. Render is the target for Java and Vercel for Next. Vercel Static IPs plus Render inbound IP rules are the selected ingress design; actual rules have not been configured or tested. The shared secret alone does not isolate the service.

## Local commands

Run npm commands from this directory:

```powershell
npm install
npm run dev:admin
npm run lint:admin
npm run typecheck:admin
npm run build:admin
npm run typecheck:mobile
npm run export:mobile
```

For Java, use Java 21 from `services/business-api`:

```powershell
mvn test
mvn -DskipTests package
```

See [implementation status](docs/IMPLEMENTATION_STATUS.md) for the verified scope and [deployment guide](docs/DEPLOYMENT_GUIDE.md) for staging prerequisites. No production deployment or database migration is authorized by these documents.
