"use client";

import { useState, type ReactNode } from "react";

import { adminNavigation } from "@/constants/navigation";

import { DashboardHeader } from "./dashboard-header";
import { DashboardSidebar } from "./dashboard-sidebar";

export function DashboardShell({ children }: { children: ReactNode }) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className="flex min-h-svh bg-background">
      <DashboardSidebar
        collapsed={sidebarCollapsed}
        navigation={adminNavigation}
        onCollapsedChange={setSidebarCollapsed}
      />
      <div className="min-w-0 flex-1">
        <DashboardHeader navigation={adminNavigation} />
        <main>{children}</main>
      </div>
    </div>
  );
}
