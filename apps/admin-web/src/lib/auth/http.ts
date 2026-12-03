import { NextRequest, NextResponse } from "next/server";
import { AuthFailure, COOKIE_NAME } from "./service";

export function response<T>(request: NextRequest, status: number, message: string, data: T): NextResponse {
  return NextResponse.json({ success: status < 400, message, data, timestamp: new Date().toISOString() }, { status, headers: { "Cache-Control": "no-store" } });
}
export function failure(request: NextRequest, error: unknown): NextResponse {
  const known = error instanceof AuthFailure ? error : new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  if (!(error instanceof AuthFailure)) console.error("Admin authentication service unavailable", error instanceof Error ? error.message : "unknown error");
  return response(request, known.status, known.message, { code: known.code, path: request.nextUrl.pathname, details: null });
}
export async function body(request: NextRequest): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AuthFailure(400, "INVALID_REQUEST", "JSON request required");
  const raw = await request.text();
  if (raw.length > 4096) throw new AuthFailure(400, "INVALID_REQUEST", "Request is too large");
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("object required");
    return parsed as Record<string, unknown>;
  } catch { throw new AuthFailure(400, "INVALID_REQUEST", "Invalid request body"); }
}
export function csrf(request: NextRequest): void {
  const origin = request.headers.get("origin");
  const allowed = process.env.AUTH_ALLOWED_ORIGIN;
  const site = request.headers.get("sec-fetch-site");
  if (!allowed || !origin || origin !== allowed || (site && site !== "same-origin" && site !== "none")) throw new AuthFailure(403, "CSRF_REJECTED", "Request origin is not allowed");
}
export function setSessionCookie(response: NextResponse, token: string, seconds: number): void {
  response.cookies.set(COOKIE_NAME, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: seconds });
}
export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(COOKIE_NAME, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
}
