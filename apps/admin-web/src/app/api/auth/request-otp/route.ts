import { NextRequest } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { AuthFailure, isAdminApplication, normalizeEmail, OTP_SECONDS } from "@/lib/auth/service";
import { body, csrf, failure, response } from "@/lib/auth/http";
import { limitAdminAuthEmail, limitAdminAuthIp } from "@/lib/auth/rate-limit";

export async function POST(request: NextRequest) {
  try {
    await limitAdminAuthIp(request);
    const input = await body(request);
    if (input.applicationType !== "employee" && !isAdminApplication(input.applicationType)) throw new AuthFailure(400, "INVALID_APPLICATION", "Valid application required");
    if (input.applicationType === "admin") csrf(request);
    const email = normalizeEmail(input.email);
    if (!email) throw new AuthFailure(400, "INVALID_EMAIL", "Enter a valid email address");
    await limitAdminAuthEmail(request, email, "request", undefined, input.applicationType);
    await (await (input.applicationType === "admin" ? authService() : employeeAuthService())).requestOtp(email);
    return response(request, 200, "If the account is eligible, a verification code has been sent", { expiresInSeconds: OTP_SECONDS });
  } catch (error) { return failure(request, error); }
}
