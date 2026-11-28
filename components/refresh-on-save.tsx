"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { SAVED_EVENT } from "@/lib/use-autosave";

/**
 * Re-renders the current server page when a save queued from another screen
 * (e.g. an editor that was just closed) finishes, so its cards are not stale.
 */
export function RefreshOnSave() {
  const router = useRouter();

  useEffect(() => {
    const refresh = () => router.refresh();
    window.addEventListener(SAVED_EVENT, refresh);
    return () => window.removeEventListener(SAVED_EVENT, refresh);
  }, [router]);

  return null;
}
