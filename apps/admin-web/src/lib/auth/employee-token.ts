import { createHmac, timingSafeEqual } from "node:crypto";

const ACCESS_SECONDS = 15 * 60;
function secret(): string {
  const value = process.env.EXPO_ACCESS_TOKEN_SECRET;
  if (!value || value.length < 32) throw new Error("EXPO_ACCESS_TOKEN_SECRET must contain at least 32 characters");
  return value;
}
export function validateEmployeeAccessTokenConfiguration(): void { secret(); }
function signature(payload: string): string { return createHmac("sha256", secret()).update(payload).digest("base64url"); }

export function issueEmployeeAccessToken(sessionId: string): { accessToken: string; expiresInSeconds: number } {
  const payload = Buffer.from(JSON.stringify({ version: 1, application: "employee", sessionId, expiresAt: Date.now() + ACCESS_SECONDS * 1000 })).toString("base64url");
  return { accessToken: `pfe1.${payload}.${signature(payload)}`, expiresInSeconds: ACCESS_SECONDS };
}

export function employeeSessionIdFromAccessToken(token: string | undefined): string | null {
  if (!token || token.length > 500) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "pfe1" || !/^[A-Za-z0-9_-]+$/.test(parts[1]) || !/^[A-Za-z0-9_-]+$/.test(parts[2])) return null;
  const expected = Buffer.from(signature(parts[1]));
  const supplied = Buffer.from(parts[2]);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const payload: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (!payload || typeof payload !== "object") return null;
    const value = payload as Record<string, unknown>;
    return value.version === 1 && value.application === "employee" && typeof value.sessionId === "string" && /^[a-f0-9]{24}$/.test(value.sessionId) && typeof value.expiresAt === "number" && value.expiresAt > Date.now() && value.expiresAt <= Date.now() + ACCESS_SECONDS * 1000 ? value.sessionId : null;
  } catch { return null; }
}
