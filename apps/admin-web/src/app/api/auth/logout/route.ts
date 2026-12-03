import { NextRequest } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { COOKIE_NAME } from "@/lib/auth/service";
import { clearSessionCookie, csrf, failure, response } from "@/lib/auth/http";

export async function POST(request: NextRequest) {
  try {
    csrf(request);
    if (request.cookies.has(COOKIE_NAME)) await (await authService()).logout(request.cookies.get(COOKIE_NAME)?.value);
    const output = response(request, 200, "Signed out", { loggedOut: true });
    clearSessionCookie(output);
    return output;
  } catch (error) { return failure(request, error); }
}
