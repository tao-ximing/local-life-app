import { differenceInYears, parseISO } from "date-fns";

import { getMessages, type Language } from "@/lib/i18n";
import type { CalorieEstimate } from "@/lib/types";

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function summarizeText(input: string, limit = 90) {
  const cleaned = input.replace(/\s+/g, " ").trim();

  if (!cleaned) {
    return "";
  }

  if (cleaned.length <= limit) {
    return cleaned;
  }

  return `${cleaned.slice(0, limit).trim()}...`;
}

export function buildTodoSummary(completed: number, total: number, lang: Language = "en") {
  const messages = getMessages(lang);

  if (total === 0) {
    return messages.todo.emptySummary;
  }

  return messages.todo.progressSummary
    .replace("{completed}", String(completed))
    .replace("{total}", String(total));
}

export function calculateAge(birthday: string | Date | null | undefined) {
  if (!birthday) {
    return null;
  }

  const parsed = birthday instanceof Date ? birthday : parseISO(birthday);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return differenceInYears(new Date(), parsed);
}

export function formatEstimateRange(
  estimate: CalorieEstimate | null | undefined,
  lang: Language,
  unitLabel?: string,
) {
  if (!estimate || estimate.low === null || estimate.high === null) {
    return "";
  }

  const unit = unitLabel ?? (lang === "zh" ? "千卡" : "kcal");
  return lang === "zh"
    ? `约 ${estimate.low}-${estimate.high} ${unit}`
    : `About ${estimate.low}-${estimate.high} ${unit}`;
}

export function isBlankRecord(values: Array<string | null | undefined>) {
  return values.every((value) => !value || !value.trim());
}

const SAFE_NEXT_PREFIXES = ["/today", "/day/", "/calendar", "/daily-record/", "/diary/", "/diet/", "/fitness/", "/todo", "/mine"];

/**
 * Validates a post-login redirect target. Only same-origin, in-app relative paths
 * are allowed; anything else (absolute URLs, protocol-relative URLs, javascript:,
 * backslash tricks) falls back to /calendar.
 */
export function safeNextPath(next: string | null | undefined, fallback = "/today") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return fallback;
  }

  let url: URL;

  try {
    url = new URL(next, "http://sprout.invalid");
  } catch {
    return fallback;
  }

  if (url.origin !== "http://sprout.invalid") {
    return fallback;
  }

  const allowed = SAFE_NEXT_PREFIXES.some(
    (prefix) => url.pathname === prefix || url.pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`),
  );

  return allowed ? `${url.pathname}${url.search}` : fallback;
}
