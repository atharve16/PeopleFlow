import { NextRequest } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { COOKIE_NAME } from "@/lib/auth/service";
import { csrf, failure, response, setSessionCookie } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  try {
    csrf(request);
    const result = await (await authService()).refresh(request.cookies.get(COOKIE_NAME)?.value);
    const output = response(request, 200, "Session renewed", { user: result.user, applicationType: "admin", expiresInSeconds: result.expiresInSeconds });
    setSessionCookie(output, result.token, result.expiresInSeconds);
    return output;
  } catch (error) { return failure(request, error); }
}
