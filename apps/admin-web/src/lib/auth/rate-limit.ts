import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { unstable_checkRateLimit as checkRateLimit } from "@vercel/firewall";
import type { NextRequest } from "next/server";
import { AuthFailure } from "./service";

type Operation = "request" | "verify";
type Check = typeof checkRateLimit;

// These IDs must match published Vercel Firewall SDK rules. The Firewall owns the
// counters across function instances; this application never counts in memory.
export const RATE_LIMIT_IDS = {
  ip: "peopleflow-admin-auth-ip",
  requestEmail: "peopleflow-admin-otp-request-email",
  verifyEmail: "peopleflow-admin-otp-verify-email",
} as const;

function firewallHeaders(request: NextRequest): { headers: Headers; developmentHost?: string } {
  const allowedOrigin = process.env.AUTH_ALLOWED_ORIGIN;
  if (!allowedOrigin) throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  let host: string;
  try { host = new URL(allowedOrigin).host; }
  catch { throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable"); }

  let ip: string;
  let developmentHost: string | undefined;
  if (process.env.VERCEL === "1") {
    // Vercel overwrites these headers at ingress. Never use a client-provided
    // X-Client-IP or the first entry of an arbitrary forwarding chain.
    const real = request.headers.get("x-real-ip");
    const forwarded = request.headers.get("x-forwarded-for");
    if (!real || real !== forwarded || !isIP(real)) throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
    ip = real;
  } else if (process.env.NODE_ENV === "development" && process.env.AUTH_FIREWALL_HOST_FOR_DEVELOPMENT) {
    // Local development can use rules on an explicitly configured preview host.
    // The fixed loopback key does not read any spoofable forwarding header.
    ip = "127.0.0.1";
    developmentHost = process.env.AUTH_FIREWALL_HOST_FOR_DEVELOPMENT;
    if (!/^[a-z0-9.-]+$/i.test(developmentHost)) throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  } else {
    throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  }

  // The SDK needs only these headers. Pin Host to the configured origin so a
  // supplied Host header cannot steer its server-to-server check elsewhere.
  return { headers: new Headers({ host, "x-real-ip": ip, "x-forwarded-for": ip }), developmentHost };
}

async function enforce(id: string, headers: Headers, developmentHost: string | undefined, checker: Check, key?: string): Promise<void> {
  try {
    const result = await checker(id, { headers, ...(key ? { rateLimitKey: key } : {}), ...(developmentHost ? { firewallHostForDevelopment: developmentHost } : {}), timeout: 3000 });
    if (result.rateLimited || result.error === "blocked") throw new AuthFailure(429, "RATE_LIMITED", "Too many requests. Try again later");
    if (result.error === "not-found") throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  } catch (error) {
    if (error instanceof AuthFailure) throw error;
    throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  }
}

export async function limitAdminAuthIp(request: NextRequest, checker: Check = checkRateLimit): Promise<void> {
  const { headers, developmentHost } = firewallHeaders(request);
  await enforce(RATE_LIMIT_IDS.ip, headers, developmentHost, checker);
}

export async function limitAdminAuthEmail(request: NextRequest, email: string, operation: Operation, checker: Check = checkRateLimit, applicationType: "admin" | "employee" = "admin"): Promise<void> {
  const { headers, developmentHost } = firewallHeaders(request);
  const secret = process.env.OTP_HASH_SECRET;
  if (!secret || secret.length < 32) throw new AuthFailure(503, "AUTH_UNAVAILABLE", "Authentication is temporarily unavailable");
  const key = `${applicationType}-email:${createHmac("sha256", secret).update(`rate-limit:${applicationType}:${email}`).digest("hex")}`;
  await enforce(operation === "request" ? RATE_LIMIT_IDS.requestEmail : RATE_LIMIT_IDS.verifyEmail, headers, developmentHost, checker, key);
}
