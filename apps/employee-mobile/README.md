# Employee mobile application

This React Native and Expo app uses Next.js employee OTP endpoints and `/api/v1` gateway routes. Set `EXPO_PUBLIC_API_BASE_URL` to the HTTPS Next.js staging origin in a local `.env`; it must never point to Java. The rotating refresh token is stored in Expo SecureStore; the short-lived access token stays in memory.

Screens implemented locally: employee sign-in, dashboard, attendance GPS check-in/out and history/corrections, leave application/history/cancellation, holidays, payroll/payslips, notifications/read state, and profile. Java enforces attendance geofencing and employee ownership. The app has typechecked and exported an Android JavaScript bundle. It has **not** been tested against staging accounts or on an Android device; no APK has been built.

From the monorepo root: `npm run typecheck:mobile`, `npm run export:mobile`, or `npm run start --workspace @hrms/employee-mobile`.
