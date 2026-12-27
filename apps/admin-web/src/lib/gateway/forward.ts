import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { authService, employeeAuthService } from "@/lib/auth/runtime";
import { AuthFailure, COOKIE_NAME } from "@/lib/auth/service";
import { employeeSessionIdFromAccessToken } from "@/lib/auth/employee-token";
import { csrf, failure, response } from "@/lib/auth/http";
import { allowedAdminRoute, allowedEmployeeRoute, businessRouteTemplate } from "./allowlist";

const requestHeaders = ["accept", "content-type", "if-none-match", "if-modified-since", "range"];
const responseHeaders = ["content-type", "content-disposition", "etag", "last-modified", "accept-ranges", "content-range", "server-timing"];
const validRequestId = /^[A-Za-z0-9._-]{1,100}$/;
const upstreamTimeoutMs = 24_000;

async function fetchUpstream(url: URL, init: RequestInit, request: NextRequest, path: string[]): Promise<Response> {
  const retryable = request.method === "GET" && !path.includes("reports");
  const deadline = Date.now() + upstreamTimeoutMs;
  for (let attempt = 0; ; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new DOMException("Upstream timed out", "TimeoutError");
    try {
      const upstream = await fetch(url, {
        ...init,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(remaining)]),
      });
      if (!retryable || attempt >= 1 || ![502, 503, 504].includes(upstream.status)) return upstream;
      await upstream.body?.cancel();
    } catch (error) {
      if (request.signal.aborted || !retryable || attempt >= 1) throw error;
    }
    const delay = Math.min(150 + Math.random() * 100, Math.max(0, deadline - Date.now()));
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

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

async function forwardRequest(
  request: NextRequest,
  path: string[],
  application: "admin" | "employee" | null
): Promise<NextResponse> {
  const started = performance.now();
  const candidate = request.headers.get("x-request-id");
  const requestId =
    candidate && validRequestId.test(candidate) ? candidate : randomUUID();

  let authMs = 0;
  let upstreamMs = 0;
  let stage = "route";
  let status = 500;

  try {
    if (!application) {
      throw new AuthFailure(404, "NOT_FOUND", "API route not found");
    }

    if (
      [...request.headers.keys()].some((key) =>
        key.toLowerCase().startsWith("x-hrms-internal-")
      )
    ) {
      throw new AuthFailure(
        400,
        "INVALID_REQUEST",
        "Untrusted identity headers are not accepted"
      );
    }

    stage = "auth";
    const authStarted = performance.now();

    let userId: string;

    try {
      if (application === "admin") {
        if (request.headers.has("authorization")) {
          throw new AuthFailure(
            400,
            "INVALID_REQUEST",
            "Untrusted identity headers are not accepted"
          );
        }

        if (request.method !== "GET" && request.method !== "HEAD") {
          csrf(request);
        }

        const token = request.cookies.get(COOKIE_NAME)?.value;

        if (!token) {
          throw new AuthFailure(
            401,
            "UNAUTHORIZED",
            "Authentication required"
          );
        }

        const session = await (await authService()).validate(token);

        if (
          !session ||
          session.user.role !== "ADMIN" ||
          session.user.status !== "ACTIVE" ||
          session.user.applicationType !== "admin" ||
          !session.user.id
        ) {
          throw new AuthFailure(
            401,
            "UNAUTHORIZED",
            "Authentication required"
          );
        }

        userId = session.user.id;
      } else {
        const authorization = request.headers.get("authorization");

        if (
          request.cookies.has(COOKIE_NAME) ||
          !authorization?.startsWith("Bearer ")
        ) {
          throw new AuthFailure(
            401,
            "UNAUTHORIZED",
            "Authentication required"
          );
        }

        const sessionId = employeeSessionIdFromAccessToken(
          authorization.slice(7)
        );

        const session = sessionId
          ? await (await employeeAuthService()).validateSessionId(sessionId)
          : null;

        if (
          !session ||
          session.user.role !== "EMPLOYEE" ||
          session.user.status !== "ACTIVE" ||
          session.user.applicationType !== "employee" ||
          !session.user.id
        ) {
          throw new AuthFailure(
            401,
            "UNAUTHORIZED",
            "Authentication required"
          );
        }

        userId = session.user.id;
      }
    } finally {
      authMs = performance.now() - authStarted;
    }

    stage = "configuration";

    const secret = process.env.INTERNAL_API_SHARED_SECRET;

    if (!secret || secret.length < 32) {
      throw new Error(
        "INTERNAL_API_SHARED_SECRET must contain at least 32 characters"
      );
    }

    const url = upstreamUrl(path, request.nextUrl.search);
    const headers = new Headers();

    for (const name of requestHeaders) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }

    if (application === "employee" && request.method === "POST" && path[0] === "attendance"
        && (path[1] === "check-in" || path[1] === "check-out")) {
      const key = request.headers.get("idempotency-key");
      if (key) headers.set("Idempotency-Key", key);
    }

    headers.set("X-Request-ID", requestId);
    headers.set("X-HRMS-Internal-Secret", secret);
    headers.set("X-HRMS-Internal-User-Id", userId);
    headers.set("X-HRMS-Internal-Application", application);

    stage = "body";

    const body =
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : await request.arrayBuffer();

    if (body && body.byteLength > 10 * 1024 * 1024) {
      throw new AuthFailure(
        413,
        "REQUEST_TOO_LARGE",
        "Request body is too large"
      );
    }

    stage = "upstream";
    const upstreamStarted = performance.now();

    let upstream: Response;

    try {
      upstream = await fetchUpstream(url, {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        redirect: "manual",
      }, request, path);
    } finally {
      upstreamMs = performance.now() - upstreamStarted;
    }

    status = upstream.status;

    const forwarded = new Headers({
      "Cache-Control": "no-store",
      "X-Request-ID": requestId,
    });

    for (const name of responseHeaders) {
      const value = upstream.headers.get(name);
      if (value) forwarded.set(name, value);
    }

    const totalMs = performance.now() - started;

    forwarded.set(
      "Server-Timing",
      `gateway;dur=${totalMs.toFixed(1)}, auth;dur=${authMs.toFixed(1)}, upstream;dur=${upstreamMs.toFixed(1)}, total;dur=${totalMs.toFixed(1)}`
    );

    return new NextResponse(
      upstream.status === 204 || upstream.status === 304
        ? null
        : upstream.body,
      {
        status: upstream.status,
        headers: forwarded,
      }
    );
  } catch (error) {
    let result: NextResponse;

    if (request.signal.aborted) {
      result = new NextResponse(null, { status: 499, headers: { "Cache-Control": "no-store" } });
    } else if (error instanceof AuthFailure) {
      result = failure(request, error);
    } else {
      const timeout =
        error instanceof Error &&
        (error.name === "TimeoutError" || (error.name === "AbortError" && !request.signal.aborted));

      const code =
        stage === "configuration"
          ? "UPSTREAM_CONFIGURATION_ERROR"
          : timeout
            ? "UPSTREAM_TIMEOUT"
            : "UPSTREAM_UNAVAILABLE";

      const httpStatus = timeout ? 504 : 502;

      result = response(
        request,
        httpStatus,
        timeout
          ? "Business API timed out"
          : "Business API is temporarily unavailable",
        {
          code,
          path: request.nextUrl.pathname,
          details: null,
        }
      );

      console.error(
        JSON.stringify({
          event: "gateway_failure",
          method: request.method,
          route: businessRouteTemplate(request.method, path),
          requestId,
          stage,
          code,
          errorType:
            error instanceof Error ? error.name : "unknown",
        })
      );
    }

    status = result.status;
    result.headers.set("X-Request-ID", requestId);
    result.headers.set(
      "Server-Timing",
      `gateway;dur=${Math.round(performance.now() - started)}, auth;dur=${Math.round(authMs)}, upstream;dur=${Math.round(upstreamMs)}`
    );

    return result;
  } finally {
    console.info(
      JSON.stringify({
        event: "gateway_request",
        method: request.method,
        route: businessRouteTemplate(request.method, path),
        requestId,
        status,
        durationMs: Math.round(performance.now() - started),
        authMs: Math.round(authMs),
        upstreamMs: Math.round(upstreamMs),
      })
    );
  }
}

