import * as SecureStore from "expo-secure-store";

const STORAGE_KEY = "peopleflow.employee.refresh";
const base = process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/$/, "");
let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let sessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null): void { sessionExpired = handler; }

type Envelope<T> = { success: boolean; message?: string; data: T; code?: string };
type Credentials = { accessToken: string; refreshToken: string };
class ApiError extends Error { constructor(readonly status: number, message: string) { super(message); } }

function endpoint(path: string): string {
  if (!base || !/^https:\/\/[^/]+$/.test(base)) throw new Error("Set EXPO_PUBLIC_API_BASE_URL to the HTTPS Next.js website origin");
  return `${base}${path}`;
}

async function raw<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(endpoint(path), { ...init, headers: { Accept: "application/json", "Content-Type": "application/json", ...init.headers } });
  let envelope: Envelope<T>;
  try { envelope = await response.json() as Envelope<T>; }
  catch { throw new ApiError(response.status, `Request failed (${response.status})`); }
  if (!response.ok || envelope.success === false) throw new ApiError(response.status, envelope.message || `Request failed (${response.status})`);
  return envelope.data;
}

function postBody(value: unknown): RequestInit { return { method: "POST", body: JSON.stringify(value) }; }
async function saveCredentials(value: Credentials): Promise<void> {
  await SecureStore.setItemAsync(STORAGE_KEY, value.refreshToken);
  accessToken = value.accessToken;
}
export async function clearCredentials(): Promise<void> {
  accessToken = null;
  await SecureStore.deleteItemAsync(STORAGE_KEY);
}
export async function requestOtp(email: string): Promise<void> {
  await raw("/api/auth/request-otp", postBody({ applicationType: "employee", email }));
}
export async function verifyOtp(email: string, otp: string): Promise<void> {
  const credentials = await raw<Credentials>("/api/auth/verify-otp", postBody({ applicationType: "employee", email, otp }));
  await saveCredentials(credentials);
}
export async function refresh(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
    if (!refreshToken) return false;
    try {
      await saveCredentials(await raw<Credentials>("/api/auth/refresh", postBody({ applicationType: "employee", refreshToken })));
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) { await clearCredentials(); return false; }
      throw error;
    }
  })();
  try { return await refreshInFlight; } finally { refreshInFlight = null; }
}
export async function logout(): Promise<void> {
  const refreshToken = await SecureStore.getItemAsync(STORAGE_KEY);
  try { if (refreshToken) await raw("/api/auth/logout", postBody({ applicationType: "employee", refreshToken })); }
  catch { /* A local sign-out still clears device credentials when offline. */ }
  finally { await clearCredentials(); }
}
export async function business<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  if (!accessToken && !(await refresh())) { sessionExpired?.(); throw new Error("Please sign in again"); }
  const send = async () => {
    const response = await fetch(endpoint(`/api/v1/${path}`), {
      method, headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (response.status === 401) return { expired: true as const };
    let envelope: Envelope<T>;
    try { envelope = await response.json() as Envelope<T>; }
    catch { throw new Error(`Request failed (${response.status})`); }
    if (!response.ok || !envelope.success) throw new Error(envelope.message || `Request failed (${response.status})`);
    return { expired: false as const, data: envelope.data };
  };
  let result = await send();
  if (result.expired) {
    if (!(await refresh())) { sessionExpired?.(); throw new Error("Please sign in again"); }
    result = await send();
  }
  if (result.expired) { await clearCredentials(); sessionExpired?.(); throw new Error("Please sign in again"); }
  return result.data as T;
}
