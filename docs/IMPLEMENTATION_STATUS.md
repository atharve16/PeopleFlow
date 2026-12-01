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
- Implement Next.js OTP, SMTP, application-specific sessions, and protected API gateway in a later approved phase.
- Migrate Java business service code to the new project; keep legacy Java authentication until the replacement boundary is ready and tested.
- Verify MongoDB identity links, hosting connectivity, SMTP, shared-secret deployment, and in-app notification behavior before cutover.

## Blockers and boundaries

- Production database records, credentials, deployment topology, and SMTP delivery were not inspected or modified.
- `client/` and `server/` are read-only reference repositories, with pre-existing frontend working-tree changes.
- No authentication, business APIs, geofencing improvements, database migration, deployment, commit, or push is part of this foundation task.
- The shell currently contains no authentication or business data. Future routes are not functional yet. Below 1024px there is intentionally no primary navigation, per the approved decision.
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
