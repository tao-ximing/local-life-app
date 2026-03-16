"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, UserRound } from "lucide-react";

import { useLanguage } from "@/components/providers/language-provider";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { messages } = useLanguage();
  const items = [
    {
      href: "/calendar",
      label: messages.nav.calendar,
      icon: CalendarDays,
      match: (value: string) => !value.startsWith("/mine"),
    },
    {
      href: "/mine",
      label: messages.nav.mine,
      icon: UserRound,
      match: (value: string) => value.startsWith("/mine"),
    },
  ];

  return (
    <nav className="app-card sticky bottom-0 mt-auto flex items-center justify-around rounded-[26px] px-4 py-3">
      {items.map((item) => {
        const active = item.match(pathname);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex min-w-24 flex-col items-center gap-1 rounded-2xl px-4 py-2 text-xs font-medium transition",
              active ? "bg-[var(--app-primary)]/16 text-[var(--app-primary-deep)]" : "text-[var(--app-muted)]",
            )}
          >
            <Icon className={cn("h-5 w-5", active && "scale-105")} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
