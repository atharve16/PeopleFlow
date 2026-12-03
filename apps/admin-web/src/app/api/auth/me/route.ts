import { NextRequest } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { employeeSessionIdFromAccessToken } from "@/lib/auth/employee-token";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { failure, response } from "@/lib/auth/http";

export async function GET(request: NextRequest) {
  try {
    const authorization = request.headers.get("authorization");
    if (authorization) {
      if (request.cookies.has(COOKIE_NAME) || !authorization.startsWith("Bearer ")) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      const sessionId = employeeSessionIdFromAccessToken(authorization.slice(7));
      const employee = sessionId ? await (await employeeAuthService()).validateSessionId(sessionId) : null;
      if (!employee) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      return response(request, 200, "Current employee", employee.user);
    }
    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    const session = await (await authService()).validate(token);
    if (!session) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    return response(request, 200, "Current admin", session.user);
  } catch (error) { return failure(request, error); }
}
