import * as SecureStore from "expo-secure-store";
import { ApiError } from "./errors";

const STORAGE_KEY = "peopleflow.employee.refresh";
const configuredOrigin = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
let accessToken: string | null = null;
let restoredUser: EmployeeUser | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let sessionExpired: (() => void) | null = null;

export type EmployeeUser = {
  id: string;
  email: string;
  role: "EMPLOYEE";
  status: "ACTIVE";
  employeeId: string;
  applicationType: "employee";
};
type Envelope<T> = { success: boolean; message?: string; data: T; timestamp?: string };
type Credentials = { accessToken: string; refreshToken: string; user: EmployeeUser };

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpired = handler;
}

function endpoint(path: string): string {
  if (!configuredOrigin || !/^https:\/\/[^/]+$/.test(configuredOrigin)) {
    throw new Error("PeopleFlow mobile needs a valid HTTPS website URL");
  }
  return configuredOrigin + path;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(endpoint(path), {
      ...init,
      headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    });
  } catch {
    throw new ApiError(0, "NETWORK_UNAVAILABLE", "No network connection. Check your connection and try again.");
  }
  let envelope: Envelope<T>;
  try { envelope = await response.json() as Envelope<T>; }
  catch { throw new ApiError(response.status, null, `PeopleFlow returned an unreadable response (${response.status}).`); }
  if (!response.ok || envelope.success === false) {
    const data = envelope.data as { code?: unknown } | null;
    const code = data && typeof data.code === "string" ? data.code : null;
    throw new ApiError(response.status, code, envelope.message || `Request failed (${response.status})`);
  }
  return envelope.data;
}

function jsonBody(value: unknown): RequestInit { return { method: "POST", body: JSON.stringify(value) }; }

async function saveCredentials(credentials: Credentials): Promise<void> {
  if (credentials.user?.role !== "EMPLOYEE" || credentials.user?.applicationType !== "employee" || !credentials.accessToken || !credentials.refreshToken) {
    throw new ApiError(401, "INVALID_SCOPE", "This account cannot sign in to the employee app.");
  }
  await SecureStore.setItemAsync(STORAGE_KEY, credentials.refreshToken);
  accessToken = credentials.accessToken;
  restoredUser = credentials.user;
}

export async function clearCredentials(): Promise<void> {
  accessToken = null;
  restoredUser = null;
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}

export async function requestOtp(email: string): Promise<{ expiresInSeconds: number }> {
  return request<{ expiresInSeconds: number }>("/api/auth/request-otp", jsonBody({ applicationType: "employee", email }));
}

export async function verifyOtp(email: string, otp: string): Promise<EmployeeUser> {
  const credentials = await request<Credentials>("/api/auth/verify-otp", jsonBody({ applicationType: "employee", email, otp }));
  await saveCredentials(credentials);
  return credentials.user;
}

export async function refresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!refreshToken) return false;
    try {
      await saveCredentials(await request<Credentials>("/api/auth/refresh", jsonBody({ applicationType: "employee", refreshToken })));
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.code === "INVALID_SCOPE")) {
        await clearCredentials(); return false;
      }
      throw error;
    }
  })();
  try { return await refreshInFlight; }
  finally { refreshInFlight = null; }
}

export async function currentUser(): Promise<EmployeeUser> {
  // A successful OTP or refresh response already contains the user validated by the server.
  // Reuse it instead of making a second serial /api/auth/me round trip on app launch.
  if (restoredUser) return restoredUser;
  if (!accessToken && !(await refresh())) throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  if (restoredUser) return restoredUser;
  let user: EmployeeUser;
  try { user = await request<EmployeeUser>("/api/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } }); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) await clearCredentials();
    throw error;
  }
  if (user.role !== "EMPLOYEE" || user.applicationType !== "employee") {
    await clearCredentials();
    throw new ApiError(401, "INVALID_SCOPE", "This account cannot use the employee app.");
  }
  return user;
}

export async function logout(): Promise<boolean> {
  const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
  let revoked = !refreshToken;
  try {
    if (refreshToken) { await request("/api/auth/logout", jsonBody({ applicationType: "employee", refreshToken })); revoked = true; }
  } catch {
    // Clear device credentials even when offline; this device cannot reuse them.
  } finally { await clearCredentials(); }
  return revoked;
}

export async function business<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (!/^[A-Za-z0-9/_?&=.-]+$/.test(path) || path.startsWith("admin/") || path.includes("..") || path.startsWith("/")) {
    throw new Error("Invalid employee API route");
  }
  if (!accessToken && !(await refresh())) {
    sessionExpired?.(); throw new ApiError(401, "UNAUTHORIZED", "Please sign in again.");
  }
  const send = () => request<T>(`/api/v1/${path}`, {
    method, headers: { Authorization: `Bearer ${accessToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  try { return await send(); }
  catch (error) { if (!(error instanceof ApiError) || error.status !== 401) throw error; }
  if (!(await refresh())) {
    sessionExpired?.(); throw new ApiError(401, "UNAUTHORIZED", "Your session expired. Sign in again.");
  }
  try { return await send(); }
  catch (error) {
    if (error instanceof ApiError && error.status === 401) { await clearCredentials(); sessionExpired?.(); }
    throw error;
  }
}
