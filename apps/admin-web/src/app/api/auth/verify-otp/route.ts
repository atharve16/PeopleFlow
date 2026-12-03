import { NextRequest } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { issueEmployeeAccessToken, validateEmployeeAccessTokenConfiguration } from "@/lib/auth/employee-token";
import { AuthFailure, isAdminApplication, normalizeEmail } from "@/lib/auth/service";
import { body, csrf, failure, response, setSessionCookie } from "@/lib/auth/http";
import { limitAdminAuthEmail, limitAdminAuthIp } from "@/lib/auth/rate-limit";

export async function POST(request: NextRequest) {
  try {
    await limitAdminAuthIp(request);
    const input = await body(request);
    if (input.applicationType !== "employee" && !isAdminApplication(input.applicationType)) throw new AuthFailure(400, "INVALID_APPLICATION", "Valid application required");
    if (input.applicationType === "admin") csrf(request);
    else validateEmployeeAccessTokenConfiguration();
    const email = normalizeEmail(input.email);
    if (!email || typeof input.otp !== "string" || !/^\d{6}$/.test(input.otp)) throw new AuthFailure(400, "INVALID_REQUEST", "Enter a valid email and six-digit code");
    await limitAdminAuthEmail(request, email, "verify", undefined, input.applicationType);
    const result = await (await (input.applicationType === "admin" ? authService() : employeeAuthService())).verifyOtp(email, input.otp);
    if (input.applicationType === "employee") {
      const access = issueEmployeeAccessToken(result.sessionId);
      return response(request, 200, "Signed in", { user: result.user, applicationType: "employee", ...access, refreshToken: result.token });
    }
    const output = response(request, 200, "Signed in", { user: result.user, applicationType: "admin", expiresInSeconds: result.expiresInSeconds });
    setSessionCookie(output, result.token, result.expiresInSeconds);
    return output;
  } catch (error) { return failure(request, error); }
}
