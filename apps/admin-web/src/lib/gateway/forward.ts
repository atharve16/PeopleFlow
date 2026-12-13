import { NextRequest, NextResponse } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { employeeSessionIdFromAccessToken } from "@/lib/auth/employee-token";
import { csrf, failure, response } from "@/lib/auth/http";
import { allowedAdminRoute, allowedEmployeeRoute } from "./allowlist";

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

export async function forwardBusinessRequest(request: NextRequest, path: string[]): Promise<NextResponse> {
  const application = allowedAdminRoute(request.method, path) ? "admin" : allowedEmployeeRoute(request.method, path) ? "employee" : null;
  return forwardRequest(request, path, application);
}

export async function forwardAdminRequest(request: NextRequest, path: string[]): Promise<NextResponse> {
  return forwardRequest(request, path, allowedAdminRoute(request.method, path) ? "admin" : null);
}

async function forwardRequest(request: NextRequest, path: string[], application: "admin" | "employee" | null): Promise<NextResponse> {
  const startedAt = performance.now();
  let authMs = 0;
  let javaMs = 0;
  let upstreamStatus = 0;
  try {
    if (!application) throw new AuthFailure(404, "NOT_FOUND", "API route not found");
    if ([...request.headers.keys()].some((key) => key.toLowerCase().startsWith("x-hrms-internal-"))) throw new AuthFailure(400, "INVALID_REQUEST", "Untrusted identity headers are not accepted");
    let userId: string;
    if (application === "admin") {
      if (request.headers.has("authorization")) throw new AuthFailure(400, "INVALID_REQUEST", "Untrusted identity headers are not accepted");
      if (request.method !== "GET") csrf(request);
      const token = request.cookies.get(COOKIE_NAME)?.value;
      if (!token) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      const session = await (await authService()).validate(token);
      if (!session || session.user.role !== "ADMIN" || session.user.status !== "ACTIVE" || session.user.applicationType !== "admin" || !session.user.id) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      userId = session.user.id;
    } else {
      const authorization = request.headers.get("authorization");
      if (request.cookies.has(COOKIE_NAME) || !authorization?.startsWith("Bearer ")) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      const sessionId = employeeSessionIdFromAccessToken(authorization.slice(7));
      const session = sessionId ? await (await employeeAuthService()).validateSessionId(sessionId) : null;
      if (!session || session.user.role !== "EMPLOYEE" || session.user.applicationType !== "employee") throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
      userId = session.user.id;
    }

    authMs = performance.now() - startedAt;
    const secret = process.env.INTERNAL_API_SHARED_SECRET;
    if (!secret || secret.length < 32) throw new Error("INTERNAL_API_SHARED_SECRET must contain at least 32 characters");
    const headers = new Headers();
    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set("X-HRMS-Internal-Secret", secret);
    headers.set("X-HRMS-Internal-User-Id", userId);
    headers.set("X-HRMS-Internal-Application", application);

    const body = request.method === "GET" ? undefined : await request.arrayBuffer();
    if (body && body.byteLength > 10 * 1024 * 1024) throw new AuthFailure(413, "REQUEST_TOO_LARGE", "Request body is too large");
    const javaStartedAt = performance.now();
    const upstream = await fetch(upstreamUrl(path, request.nextUrl.search), {
      method: request.method, headers, body, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(30_000),
    });
    javaMs = performance.now() - javaStartedAt;
    upstreamStatus = upstream.status;
    const totalMs = performance.now() - startedAt;
    console.info("PeopleFlow gateway timing", {
      method: request.method,
      route: path.join("/"),
      authMs: Math.round(authMs),
      javaMs: Math.round(javaMs),
      totalMs: Math.round(totalMs),
      upstreamStatus,
    });
    const forwarded = new Headers({ "Cache-Control": "no-store", "Server-Timing": `auth;dur=${authMs.toFixed(1)}, java;dur=${javaMs.toFixed(1)}, total;dur=${totalMs.toFixed(1)}` });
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
