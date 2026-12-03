import { NextRequest } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { AuthFailure, isAdminApplication, normalizeEmail } from "@/lib/auth/service";
import { body, csrf, failure, response, setSessionCookie } from "@/lib/auth/http";
import { limitAdminAuthEmail, limitAdminAuthIp } from "@/lib/auth/rate-limit";

export async function POST(request: NextRequest) {
  try {
    csrf(request);
    await limitAdminAuthIp(request);
    const input = await body(request);
    if (!isAdminApplication(input.applicationType)) throw new AuthFailure(400, "INVALID_APPLICATION", "Admin application required");
    const email = normalizeEmail(input.email);
    if (!email || typeof input.otp !== "string" || !/^\d{6}$/.test(input.otp)) throw new AuthFailure(400, "INVALID_REQUEST", "Enter a valid email and six-digit code");
    await limitAdminAuthEmail(request, email, "verify");
    const result = await (await authService()).verifyOtp(email, input.otp);
    const output = response(request, 200, "Signed in", { user: result.user, applicationType: "admin", expiresInSeconds: result.expiresInSeconds });
    setSessionCookie(output, result.token, result.expiresInSeconds);
    return output;
  } catch (error) { return failure(request, error); }
}
