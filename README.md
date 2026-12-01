# HRMS new project

This is the **new** HRMS monorepo. The sibling `../client` (`atharve16/HRMS`) and `../server` (`atharve16/HRMS-Server`) repositories are read-only references. Do not edit, commit, or push to them. Architecture and migration plans are in [`docs/`](docs/); implementation progress is in [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md).

## Structure

| Directory | Purpose | Current state |
|---|---|---|
| `apps/admin-web/` | Next.js TypeScript admin website and future Route Handlers | Minimal foundation only; legacy admin UI not migrated |
| `apps/employee-mobile/` | Employee-only React Native Expo app | Reserved workspace; Expo not initialized |
| `packages/contracts/` | Portable DTOs, schemas, and pure utilities | Reserved workspace |
| `services/business-api/` | New Java 21 Spring Boot business service | Reserved directory; legacy Java auth untouched |
| `docs/` | Architecture, migration plans, and status | Planning documents |

The admin and employee UIs will preserve the existing workflows without copying the whole Next.js frontend into Expo. This foundation contains no authentication, business features, database connection, or Java service implementation.

## Requirements

- Node.js 20.9 or later and npm 10 or later for JavaScript workspaces.
- Java 21 and Maven will be needed when the business service is initialized in a later phase.

## Development commands

Run from this directory:

```powershell
npm install
npm run dev:admin
```

Open `http://localhost:3000` to see the temporary admin foundation page. Other available checks:

```powershell
npm run typecheck:admin
npm run lint:admin
npm run build:admin
```

The Expo app, shared contracts, and Java service do not yet have run commands. No production connection or deployment is configured.
