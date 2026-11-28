"use client";

import { useRouter } from "next/navigation";
import { useRef, type ReactNode } from "react";

/** Horizontal swipe on the week strip moves one week back or forward. */
export function WeekSwipe({ prevHref, nextHref, children }: { prevHref: string; nextHref: string; children: ReactNode }) {
  const router = useRouter();
  const start = useRef<{ x: number; y: number } | null>(null);

  return (
    <div
      onTouchStart={(event) => {
        const touch = event.touches[0];
        start.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchEnd={(event) => {
        const origin = start.current;
        start.current = null;

        if (!origin) {
          return;
        }

        const touch = event.changedTouches[0];
        const dx = touch.clientX - origin.x;
        const dy = touch.clientY - origin.y;

        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          router.push(dx > 0 ? prevHref : nextHref);
        }
      }}
    >
      {children}
    </div>
  );
}
