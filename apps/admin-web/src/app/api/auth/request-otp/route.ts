import { NextRequest } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { AuthFailure, isAdminApplication, normalizeEmail, OTP_SECONDS } from "@/lib/auth/service";
import { body, csrf, failure, response } from "@/lib/auth/http";
import { limitAdminAuthEmail, limitAdminAuthIp } from "@/lib/auth/rate-limit";

export async function POST(request: NextRequest) {
  try {
    csrf(request);
    await limitAdminAuthIp(request);
    const input = await body(request);
    if (!isAdminApplication(input.applicationType)) throw new AuthFailure(400, "INVALID_APPLICATION", "Admin application required");
    const email = normalizeEmail(input.email);
    if (!email) throw new AuthFailure(400, "INVALID_EMAIL", "Enter a valid email address");
    await limitAdminAuthEmail(request, email, "request");
    await (await authService()).requestOtp(email);
    return response(request, 200, "If the account is eligible, a verification code has been sent", { expiresInSeconds: OTP_SECONDS });
  } catch (error) { return failure(request, error); }
}
