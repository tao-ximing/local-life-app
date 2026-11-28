"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

// ---------------------------------------------------------------- shared queue
//
// One queue per saved resource (e.g. "/api/diary/2026-11-28"), shared by every
// editor instance in the tab. Saves for the same resource therefore always run
// in the order they were made, also across leaving and reopening an editor, and
// a save that is still pending when the editor unmounts keeps running (it is a
// normal request; in-app navigation does not cancel it). Only the newest
// pending value is kept: an older one that has not started yet is superseded.

type Job = { snapshot: string; send: () => Promise<boolean>; waiters: Array<(ok: boolean) => void> };
type Queue = { running: boolean; next: Job | null };
const queues = new Map<string, Queue>();

/** Fired on window after any queued save succeeds, so pages showing that data can refresh. */
export const SAVED_EVENT = "sprout:saved";

function enqueue(key: string, snapshot: string, send: () => Promise<boolean>) {
  return new Promise<boolean>((resolve) => {
    const queue = queues.get(key) ?? { running: false, next: null };
    queues.set(key, queue);
    const waiters = queue.next ? [...queue.next.waiters, resolve] : [resolve];
    queue.next = { snapshot, send, waiters };

    if (!queue.running) {
      void drain(key, queue);
    }
  });
}

async function drain(key: string, queue: Queue) {
  queue.running = true;

  while (queue.next) {
    const job = queue.next;
    queue.next = null;
    let ok = false;

    try {
      ok = await job.send();
    } catch {
      ok = false;
    }

    if (ok) {
      clearDraft(key, job.snapshot);
      window.dispatchEvent(new CustomEvent(SAVED_EVENT, { detail: key }));
    }

    job.waiters.forEach((resolve) => resolve(ok));
  }

  queue.running = false;
}

// ---------------------------------------------------------------- local drafts
//
// Unsaved edits are also kept in localStorage until the server has them, so a
// failed save, a reload or a closed tab never loses text: reopening the editor
// restores the draft and saves it. A draft is removed as soon as it matches
// what the server has.

const draftKey = (key: string) => `sprout.draft:${key}`;

function readDraft(key: string): string | null {
  try {
    return window.localStorage.getItem(draftKey(key));
  } catch {
    return null;
  }
}

function writeDraft(key: string, snapshot: string) {
  try {
    window.localStorage.setItem(draftKey(key), snapshot);
  } catch {
    // Storage full or blocked: the in-memory queue still saves.
  }
}

function dropDraft(key: string) {
  try {
    window.localStorage.removeItem(draftKey(key));
  } catch {
    // ignore
  }
}

/** Removes the draft only if it is exactly what was just saved (a newer edit may have replaced it). */
function clearDraft(key: string, snapshot: string) {
  if (readDraft(key) === snapshot) {
    dropDraft(key);
  }
}

// Chrome refuses keepalive bodies over 64 KB (counted in bytes); bigger ones rely on the draft.
const KEEPALIVE_LIMIT = 60_000;
const byteLength = (text: string) => new TextEncoder().encode(text).length;

/**
 * Saves `value` shortly after it stops changing, through the shared queue for
 * `key`.
 *
 * - `save` returns whether the server accepted the value.
 * - `canSave` holds back values the form knows are invalid.
 * - `draft` keeps unsaved edits in localStorage and hands them to `onRestore`
 *   when an editor for the same `key` opens with different server data.
 * - `markSaved(value)` tells the hook the server already has `value` (e.g. after
 *   loading the latest version), so it is not written back.
 */
export function useAutosave<T>(
  key: string,
  value: T,
  save: (value: T, options: { keepalive: boolean }) => Promise<boolean>,
  {
    delay = 700,
    canSave = true,
    draft = false,
    onRestore,
  }: { delay?: number; canSave?: boolean; draft?: boolean; onRestore?: (value: T) => void } = {},
) {
  const serialized = JSON.stringify(value);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedSnapshot, setSavedSnapshot] = useState(serialized);
  const lastSavedRef = useRef(serialized);
  const latestRef = useRef({ value, serialized, canSave });
  const saveRef = useRef(save);
  const restoreRef = useRef(onRestore);
  const timerRef = useRef<number | undefined>(undefined);
  const mountedRef = useRef(true);
  const runningRef = useRef(false);

  useLayoutEffect(() => {
    latestRef.current = { value, serialized, canSave };
    saveRef.current = save;
    restoreRef.current = onRestore;
  });

  const setSaved = useCallback((snapshot: string) => {
    lastSavedRef.current = snapshot;
    setSavedSnapshot(snapshot);
  }, []);

  const run = useCallback(async () => {
    window.clearTimeout(timerRef.current);

    // Only one loop per editor: a running loop re-reads the latest value before
    // it finishes, so a second one would just send the same value twice.
    if (runningRef.current) {
      return;
    }

    runningRef.current = true;

    try {
      // Repeat until what is on screen is what the server has: edits made while
      // a save was in flight are saved by the next pass.
      for (;;) {
        const { value: current, serialized: snapshot, canSave: allowed } = latestRef.current;

        if (!allowed || snapshot === lastSavedRef.current) {
          return;
        }

        setStatus("saving");
        const ok = await enqueue(key, snapshot, () => saveRef.current(current, { keepalive: false }));

        if (!mountedRef.current) {
          return;
        }

        if (!ok) {
          setStatus("error");
          return;
        }

        setSaved(snapshot);

        if (latestRef.current.serialized === snapshot) {
          setStatus("saved");
          return;
        }
      }
    } finally {
      runningRef.current = false;
    }
  }, [key, setSaved]);

  // Restore an unsaved draft from an earlier visit.
  useEffect(() => {
    if (!draft) {
      return;
    }

    const stored = readDraft(key);

    if (stored === null) {
      return;
    }

    if (stored === lastSavedRef.current) {
      // The server already has it (e.g. it went out with keepalive).
      dropDraft(key);
      return;
    }

    try {
      restoreRef.current?.(JSON.parse(stored) as T);
    } catch {
      dropDraft(key);
    }
  }, [draft, key]);

  useEffect(() => {
    if (serialized === lastSavedRef.current) {
      // Edited back to what the server has: any older unsaved draft is obsolete.
      if (draft) {
        dropDraft(key);
      }

      return;
    }

    if (draft) {
      writeDraft(key, serialized);
    }

    if (!canSave) {
      return;
    }

    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => void run(), delay);
  }, [serialized, canSave, delay, run, draft, key]);

  useEffect(() => {
    mountedRef.current = true;
    const pending = () => latestRef.current.canSave && latestRef.current.serialized !== lastSavedRef.current;

    // Page really unloading (reload, tab closed): best-effort keepalive request;
    // the localStorage draft covers anything that doesn't make it.
    const onPageHide = () => {
      if (pending() && byteLength(latestRef.current.serialized) < KEEPALIVE_LIMIT) {
        void saveRef.current(latestRef.current.value, { keepalive: true }).catch(() => undefined);
      }
    };
    const warn = (event: BeforeUnloadEvent) => {
      if (pending()) {
        event.preventDefault();
      }
    };

    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", warn);

    return () => {
      mountedRef.current = false;
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", warn);
      window.clearTimeout(timerRef.current);

      // Leaving the editor inside the app: hand the last edit to the shared
      // queue as a normal request; it keeps running after this unmounts.
      if (pending()) {
        const { value: current, serialized: snapshot } = latestRef.current;
        void enqueue(key, snapshot, () => saveRef.current(current, { keepalive: false }));
      }
    };
  }, [key]);

  const markSaved = useCallback(
    (saved: T) => {
      const snapshot = JSON.stringify(saved);
      setSaved(snapshot);
      clearDraft(key, snapshot);
      setStatus("idle");
    },
    [key, setSaved],
  );

  const dirty = serialized !== savedSnapshot;
  const shown: SaveStatus = status === "saving" || status === "error" ? status : dirty ? "idle" : status;

  return { status: shown, dirty, retry: run, markSaved };
}
