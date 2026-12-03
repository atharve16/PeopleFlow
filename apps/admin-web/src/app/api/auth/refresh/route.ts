import { NextRequest } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { issueEmployeeAccessToken } from "@/lib/auth/employee-token";
import { body, csrf, failure, response, setSessionCookie } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("content-type")?.startsWith("application/json")) {
      const input = await body(request);
      if (input.applicationType === "employee") {
        if (typeof input.refreshToken !== "string" || request.cookies.has(COOKIE_NAME)) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
        const result = await (await employeeAuthService()).refresh(input.refreshToken);
        return response(request, 200, "Session renewed", { user: result.user, applicationType: "employee", ...issueEmployeeAccessToken(result.sessionId), refreshToken: result.token });
      }
      if (input.applicationType !== undefined && input.applicationType !== "admin") throw new AuthFailure(400, "INVALID_APPLICATION", "Valid application required");
    }
    csrf(request);
    const result = await (await authService()).refresh(request.cookies.get(COOKIE_NAME)?.value);
    const output = response(request, 200, "Session renewed", { user: result.user, applicationType: "admin", expiresInSeconds: result.expiresInSeconds });
    setSessionCookie(output, result.token, result.expiresInSeconds);
    return output;
  } catch (error) { return failure(request, error); }
}
