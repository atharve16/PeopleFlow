"use client";

import { CircleHelp, LogOut } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import type { NavigationItem, NavigationSection } from "@/types/navigation";

function getPageTitle(pathname: string, navigation: NavigationSection[]) {
  const items = navigation.flatMap((section) => section.items.flatMap((item) => [
    item,
    ...(item.children ?? []),
  ]));
  const exactMatch = items.find((item: NavigationItem) => pathname === item.href);
  if (exactMatch) return exactMatch.label;

  const parentMatch = items.find((item: NavigationItem) => pathname.startsWith(`${item.href}/`));
  return parentMatch?.label ?? "PeopleFlow";
}

export function DashboardHeader({ navigation }: { navigation: NavigationSection[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const pageTitle = getPageTitle(pathname, navigation);

  async function signOut() {
    const result = await fetch("/api/auth/logout", { method: "POST" });
    if (result.ok) { router.replace("/login"); router.refresh(); }
  }

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center border-b border-border bg-card/95 px-4 backdrop-blur sm:px-6 lg:h-20 lg:px-8">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-foreground sm:text-base">{pageTitle}</p>
          <p className="hidden text-xs text-muted-foreground sm:block">People operations workspace</p>
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        <Button aria-label="Help and support" className="hidden sm:inline-flex" size="icon" variant="ghost">
          <CircleHelp aria-hidden="true" className="size-5" />
        </Button>
        <Button aria-label="Sign out" size="icon" variant="ghost" onClick={() => void signOut()}>
          <LogOut aria-hidden="true" className="size-5" />
        </Button>
      </div>
    </header>
  );
}
