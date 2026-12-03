import { NextRequest, NextResponse } from "next/server";
import { authService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { csrf, failure, response } from "@/lib/auth/http";
import { allowedAdminRoute } from "./allowlist";

const requestHeaders = ["accept", "content-type", "if-none-match", "if-modified-since", "range"];
const responseHeaders = ["content-type", "content-disposition", "etag", "last-modified", "accept-ranges", "content-range", "x-request-id"];

function upstreamUrl(path: readonly string[], search: string): URL {
  const raw = process.env.INTERNAL_JAVA_API_URL;
  if (!raw) throw new Error("INTERNAL_JAVA_API_URL is required");
  const base = new URL(raw);
  if (base.username || base.password || base.search || base.hash || base.pathname !== "/") throw new Error("Invalid INTERNAL_JAVA_API_URL");
  if (base.protocol !== "https:" && !(process.env.NODE_ENV !== "production" && base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname))) throw new Error("HTTPS is required for Java upstream");
  return new URL(`/api/v1/${path.map(encodeURIComponent).join("/")}${search}`, base);
}

export async function forwardAdminRequest(request: NextRequest, path: string[]): Promise<NextResponse> {
  try {
    if (!allowedAdminRoute(request.method, path)) throw new AuthFailure(404, "NOT_FOUND", "API route not found");
    if (request.headers.has("authorization") || [...request.headers.keys()].some((key) => key.toLowerCase().startsWith("x-hrms-internal-"))) throw new AuthFailure(400, "INVALID_REQUEST", "Untrusted identity headers are not accepted");
    if (request.method !== "GET") csrf(request);

    const token = request.cookies.get(COOKIE_NAME)?.value;
    if (!token) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    const session = await (await authService()).validate(token);
    if (!session || session.user.role !== "ADMIN" || session.user.status !== "ACTIVE" || session.user.applicationType !== "admin" || !session.user.id) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");

    const secret = process.env.INTERNAL_API_SHARED_SECRET;
    if (!secret || secret.length < 32) throw new Error("INTERNAL_API_SHARED_SECRET must contain at least 32 characters");
    const headers = new Headers();
    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set("X-HRMS-Internal-Secret", secret);
    headers.set("X-HRMS-Internal-User-Id", session.user.id);
    headers.set("X-HRMS-Internal-Application", "admin");

    const body = request.method === "GET" ? undefined : await request.arrayBuffer();
    if (body && body.byteLength > 10 * 1024 * 1024) throw new AuthFailure(413, "REQUEST_TOO_LARGE", "Request body is too large");
    const upstream = await fetch(upstreamUrl(path, request.nextUrl.search), {
      method: request.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30_000),
    });
    const forwarded = new Headers({ "Cache-Control": "no-store" });
    for (const name of responseHeaders) {
      const value = upstream.headers.get(name);
      if (value) forwarded.set(name, value);
    }
    // Java's response status and bytes, including CSV/XLSX, pass through unchanged.
    return new NextResponse(upstream.status === 204 || upstream.status === 304 ? null : upstream.body, { status: upstream.status, headers: forwarded });
  } catch (error) {
    if (error instanceof AuthFailure) return failure(request, error);
    console.error("Admin business gateway unavailable", error instanceof Error ? error.name : "unknown error");
    return response(request, 502, "Business API is temporarily unavailable", { code: "UPSTREAM_UNAVAILABLE", path: request.nextUrl.pathname, details: null });
  }
}
