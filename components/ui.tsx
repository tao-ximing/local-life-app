"use client";

import Link from "next/link";
import { ChevronLeft, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

// Editable text is never below 16px: iOS Safari zooms the page when a smaller
// input is focused.

// ---------------------------------------------------------------- buttons

const buttonBase =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50";

export const buttonStyles = {
  primary: cn(buttonBase, "h-12 bg-ink px-6 text-[15px] text-paper"),
  secondary: cn(buttonBase, "h-12 border border-line bg-surface px-6 text-[15px] text-ink"),
  soft: cn(buttonBase, "h-10 bg-surface-2 px-4 text-sm text-ink"),
  accent: cn(buttonBase, "h-10 bg-accent-soft px-4 text-sm text-accent"),
  ghost: cn(buttonBase, "h-10 px-3 text-sm text-ink-2"),
};

export function IconButton({
  label,
  className,
  children,
  ...props
}: { label: string; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-surface-2 active:scale-95 disabled:opacity-40",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- layout

/** Title row data an editor page passes to its client form. */
export type EditorHeader = { title: string; subtitle: string; backHref: string; backLabel: string };

/** Page title row: optional back link on the left, actions on the right. */
export function TopBar({
  backHref,
  backLabel,
  title,
  subtitle,
  actions,
}: {
  backHref?: string;
  backLabel?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-20 -mx-4 flex min-h-14 items-center gap-1 bg-paper/90 px-4 pt-2 backdrop-blur-md" style={{ top: "env(safe-area-inset-top)" }}>
      {backHref ? (
        <Link
          href={backHref}
          aria-label={backLabel}
          className="-ml-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink transition hover:bg-surface-2"
        >
          <ChevronLeft className="h-6 w-6" />
        </Link>
      ) : null}
      <div className="min-w-0 flex-1">
        {title ? <h1 className="truncate font-serif text-lg font-bold leading-tight">{title}</h1> : null}
        {subtitle ? <p className="line-clamp-2 text-xs leading-4 text-ink-2">{subtitle}</p> : null}
      </div>
      {actions ? <div className="-mr-2 flex shrink-0 items-center">{actions}</div> : null}
    </header>
  );
}

/** A large serif page heading for top-level pages. */
export function PageTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 pb-2 pt-6">
      <h1 className="font-serif text-[32px] font-bold leading-none tracking-tight">{children}</h1>
      {aside}
    </div>
  );
}

export function SectionLabel({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex min-h-6 items-center justify-between gap-3 px-1">
      <h2 className="text-[13px] font-semibold text-ink-2">{children}</h2>
      {aside}
    </div>
  );
}

/** Small autosave state shown in a page's top bar. */
export function SaveIndicator({
  status,
  labels,
  onRetry,
}: {
  status: "idle" | "saving" | "saved" | "error";
  labels: { saving: string; saved: string; error: string; retry: string };
  onRetry: () => void;
}) {
  if (status === "error") {
    return (
      <button type="button" onClick={onRetry} className="flex h-10 items-center gap-1 rounded-full bg-danger-soft px-3 text-xs font-medium text-danger">
        {labels.error} · {labels.retry}
      </button>
    );
  }

  const text = status === "saving" ? labels.saving : status === "saved" ? labels.saved : "";

  return (
    <span aria-live="polite" className="flex h-10 min-w-12 items-center justify-end px-2 text-xs text-ink-2">
      {text}
    </span>
  );
}

// ---------------------------------------------------------------- fields

/** Textarea that grows with its content, and re-measures when its width changes. */
export function AutoTextarea({
  className,
  minRows = 2,
  value,
  ...props
}: { minRows?: number } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;

    if (element) {
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    }
  }, [value]);

  useEffect(() => {
    const element = ref.current;

    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }

    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) {
        return;
      }

      width = element.clientWidth;
      element.style.height = "auto";
      element.style.height = `${element.scrollHeight}px`;
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      className={cn("block w-full resize-none bg-transparent text-base leading-7", className)}
      {...props}
    />
  );
}

export const inputStyles =
  "h-12 w-full min-w-0 rounded-2xl border border-line bg-surface px-4 text-base transition focus:border-ink-3";

/** Input with a unit label inside the field. */
export function UnitInput({
  unit,
  className,
  ...props
}: { unit: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label
      className={cn(
        "flex h-11 min-w-0 items-center gap-1 rounded-2xl bg-surface-2 px-3 transition focus-within:ring-2 focus-within:ring-line",
        className,
      )}
    >
      <input className="h-full min-w-0 flex-1 bg-transparent text-base tabular-nums" {...props} />
      <span className="shrink-0 text-xs text-ink-2">{unit}</span>
    </label>
  );
}

export function ErrorNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" aria-live="polite" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm leading-6 text-danger">
      <p>{children}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------- overlays

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Modal bottom sheet: traps focus, scrolls internally, restores focus on close. */
export function Sheet({
  open,
  onClose,
  title,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const opener = document.activeElement as HTMLElement | null;
    // Everything outside the sheet is inert: not focusable, not clickable, hidden from screen readers.
    const background = Array.from(document.body.children).filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== overlayRef.current && !element.inert,
    );
    background.forEach((element) => {
      element.inert = true;
    });
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      const panel = panelRef.current;

      if (event.key !== "Tab" || !panel) {
        return;
      }

      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE));

      if (items.length === 0) {
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (!panel.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => {
      background.forEach((element) => {
        element.inert = false;
      });
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div ref={overlayRef} className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" tabIndex={-1} aria-label={closeLabel} onClick={onClose} className="animate-fade absolute inset-0 bg-black/35" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="animate-sheet relative flex max-h-[calc(100dvh-16px)] w-full max-w-[520px] flex-col rounded-t-[28px] bg-surface outline-none"
      >
        <div className="shrink-0 px-5 pt-3">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold">{title}</h2>
            <IconButton label={closeLabel} onClick={onClose} className="-mr-2">
              <X className="h-5 w-5" />
            </IconButton>
          </div>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5" style={{ paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
