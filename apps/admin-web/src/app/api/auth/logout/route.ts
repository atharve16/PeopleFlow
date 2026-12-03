import { NextRequest } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { clearSessionCookie, body, csrf, failure, response } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("content-type")?.startsWith("application/json")) {
      const input = await body(request);
      if (input.applicationType === "employee") {
        if (typeof input.refreshToken !== "string" || request.cookies.has(COOKIE_NAME)) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
        await (await employeeAuthService()).logout(input.refreshToken);
        return response(request, 200, "Signed out", { loggedOut: true });
      }
      if (input.applicationType !== undefined && input.applicationType !== "admin") throw new AuthFailure(400, "INVALID_APPLICATION", "Valid application required");
    }
    csrf(request);
    if (request.cookies.has(COOKIE_NAME)) await (await authService()).logout(request.cookies.get(COOKIE_NAME)?.value);
    const output = response(request, 200, "Signed out", { loggedOut: true });
    clearSessionCookie(output);
    return output;
  } catch (error) { return failure(request, error); }
}
