import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookie: undefined as string | undefined, valid: false, redirect: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => mocks.cookie ? { value: mocks.cookie } : undefined }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { mocks.redirect(url); throw new Error("redirect"); } }));
vi.mock("@/lib/auth/runtime", () => ({ authService: async () => ({ validate: async () => mocks.valid ? { user: { role: "ADMIN" } } : null }) }));
vi.mock("@/components/layouts/dashboard-shell", () => ({ DashboardShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
import AdminLayout from "./layout";

beforeEach(() => { mocks.cookie = undefined; mocks.valid = false; mocks.redirect.mockClear(); });
describe("admin route protection", () => {
  it("redirects unauthenticated visitors", async () => {
    await expect(AdminLayout({ children: <span>secret</span> })).rejects.toThrow("redirect");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });
  it("renders the shell only with a valid admin session", async () => {
    mocks.cookie = "opaque"; mocks.valid = true;
    const result = await AdminLayout({ children: <span>dashboard</span> });
    expect(result.props.children.props.children).toBe("dashboard");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
  it("redirects expired or invalid sessions", async () => {
    mocks.cookie = "expired";
    await expect(AdminLayout({ children: <span>secret</span> })).rejects.toThrow("redirect");
    expect(mocks.redirect).toHaveBeenCalledWith("/login");
  });
});
