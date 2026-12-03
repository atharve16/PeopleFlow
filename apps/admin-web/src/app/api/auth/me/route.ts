import { NextRequest } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { failure, response } from "@/lib/auth/http";

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    const session = await (await authService()).validate(token);
    if (!session) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    return response(request, 200, "Current admin", session.user);
  } catch (error) { return failure(request, error); }
}
