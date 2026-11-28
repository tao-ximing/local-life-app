"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, ListChecks, UserRound } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";

// Top-level pages that show the tab bar. The day view counts as "Today" for any date.
const isTodayTab = (pathname: string) => pathname === "/today" || pathname.startsWith("/day/");
const NAV_HEIGHT = "calc(60px + env(safe-area-inset-bottom))";

/** The tab bar shows on the three top-level pages only; detail pages use the full height. */
function hasTabs(pathname: string) {
  return isTodayTab(pathname) || pathname === "/todo" || pathname === "/mine";
}

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const tabs = hasTabs(pathname);
  const style = (tabs ? { "--nav-h": NAV_HEIGHT } : {}) as CSSProperties;

  return (
    <div style={style} className="min-h-dvh">
      <main
        className="app-main mx-auto flex w-full max-w-[520px] flex-col px-4"
        style={
          {
            paddingTop: "env(safe-area-inset-top)",
            "--main-pb": tabs ? `calc(${NAV_HEIGHT} + 24px)` : "calc(24px + env(safe-area-inset-bottom))",
          } as CSSProperties
        }
      >
        {children}
      </main>
      {tabs ? <BottomNav pathname={pathname} /> : null}
    </div>
  );
}

function BottomNav({ pathname }: { pathname: string }) {
  const { messages } = useLanguage();
  const items = [
    { href: "/today", label: messages.nav.today, icon: CalendarDays, active: isTodayTab(pathname) },
    { href: "/todo", label: messages.nav.todo, icon: ListChecks, active: pathname === "/todo" },
    { href: "/mine", label: messages.nav.mine, icon: UserRound, active: pathname === "/mine" },
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/90 backdrop-blur-md"
      style={{ height: NAV_HEIGHT, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex h-[60px] max-w-[520px] items-stretch">
        {items.map((item) => {
          const active = item.active;
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition",
                active ? "text-ink" : "text-ink-3",
              )}
            >
              <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.2 : 1.8} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
