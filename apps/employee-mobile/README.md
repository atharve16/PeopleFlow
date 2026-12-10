# PeopleFlow employee Android app

This Expo application signs employees in through the Next.js OTP endpoints and sends business requests only through the Next.js employee gateway. Set `EXPO_PUBLIC_API_BASE_URL` to the HTTPS Next.js origin in a local `.env` before building. This value is public and is embedded in the APK. Never set it to the Java service URL or put a credential in it.

The refresh credential is stored in Android SecureStore. The short lived access credential stays in memory. The app checks the active employee account when restoring a session, refreshes access credentials when needed, and clears a rejected session. Offline errors leave a valid stored refresh credential available for retry.

Native screens cover OTP sign in, dashboard, GPS attendance and geofence feedback, attendance history and corrections, leave balances and requests, holidays, payroll and payslips, notifications, and profile. The app asks for precise foreground location only when the employee checks in or out. Java remains responsible for attendance eligibility, geofencing, leave rules, and ownership.

From the monorepo root, run `npm run typecheck:mobile`, `npm run test --workspace @hrms/employee-mobile`, and `npm run export:mobile`. The Android release APK is built from `apps/employee-mobile/android` with `gradlew :app:assembleRelease`. The local signing keystore and `android/keystore.properties` are ignored by Git. Keep a secure backup of them if future APKs must update the same installation. `eas.json` also defines an internal APK build profile for EAS.

Local tests and bundling do not verify OTP delivery, Java connectivity, location accuracy, or geofence behavior on a physical device. Those require approved staging accounts, a reachable staging deployment, and a physical Android phone. No staging or production database writes are part of local validation.
