import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { DashboardShell } from "@/components/layouts/dashboard-shell";
import { authService } from "@/lib/auth/runtime";
import { COOKIE_NAME } from "@/lib/auth/service";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token || !(await (await authService()).validate(token))) redirect("/login");
  return <DashboardShell>{children}</DashboardShell>;
}
