"use client";

import { Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import { AutoTextarea, ErrorNote, IconButton, PageTitle, SaveIndicator, buttonStyles } from "@/components/ui";
import { safeFetch } from "@/lib/safe-fetch";
import type { TodoItem } from "@/lib/types";
import { useAutosave } from "@/lib/use-autosave";
import { buildTodoSummary, cn } from "@/lib/utils";

// Every new row gets a fresh UUID so it can never collide with a stored id.
function newTodoId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function emptyItem(sortOrder: number): TodoItem {
  return { id: newTodoId(), title: "", details: "", completed: false, sortOrder };
}

const isBlank = (item: TodoItem) => !item.title.trim() && !item.details.trim();

/** What gets saved: rows with something written in them, in list order. */
const toPayload = (items: TodoItem[]) =>
  items.filter((item) => !isBlank(item)).map(({ id, title, details, completed }) => ({ id, title, details, completed }));

/** Always keep one open row to type into. */
const withOpenRow = (items: TodoItem[]) =>
  items.some((item) => !item.completed) ? items : [...items, emptyItem(items.length)];

function CheckCircle({ done }: { done: boolean }) {
  return (
    <span
      className={cn(
        "flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] transition",
        done ? "border-accent bg-accent text-paper" : "border-ink-3",
      )}
    >
      {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : null}
    </span>
  );
}

export function TodoForm({
  title,
  description,
  initialItems,
  initialVersion,
}: {
  title: string;
  description: string;
  initialItems: TodoItem[];
  initialVersion: number;
}) {
  const { lang, messages } = useLanguage();
  const [items, setItems] = useState<TodoItem[]>(() => withOpenRow(initialItems));
  const versionRef = useRef(initialVersion);
  const [conflict, setConflict] = useState<{ todos: TodoItem[]; version: number } | null>(null);
  const [showDone, setShowDone] = useState(false);
  // Row to focus after it renders (a new row from Enter or "add").
  const focusIdRef = useRef<string | null>(null);

  // Saves run one at a time (useAutosave), so each starts from the version the previous one returned.
  const { status, retry, markSaved } = useAutosave(
    "/api/todo",
    toPayload(items),
    async (value, { keepalive }) => {
      const response = await safeFetch("/api/todo", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ baseVersion: versionRef.current, items: value }),
        keepalive,
      });

      if (response.status === 409) {
        // Changed on another device: keep this draft on screen and let the user choose.
        const latest = (await response.json().catch(() => null)) as { todos?: TodoItem[]; version?: number } | null;

        if (latest?.todos && typeof latest.version === "number") {
          setConflict({ todos: latest.todos, version: latest.version });
        }

        return false;
      }

      if (!response.ok) {
        return false;
      }

      const result = (await response.json().catch(() => null)) as { version?: number } | null;

      if (typeof result?.version === "number") {
        versionRef.current = result.version;
      }

      return true;
    },
    { canSave: conflict === null },
  );

  function loadLatest() {
    if (!conflict) {
      return;
    }

    versionRef.current = conflict.version;
    const latest = withOpenRow(conflict.todos);
    setItems(latest);
    // The server already has exactly this list: don't write it back.
    markSaved(toPayload(latest));
    setConflict(null);
  }

  function updateItem(id: string, nextValue: Partial<TodoItem>) {
    setItems((current) => withOpenRow(current.map((item) => (item.id === id ? { ...item, ...nextValue } : item))));
  }

  function addItem() {
    const item = emptyItem(items.length);
    focusIdRef.current = item.id;
    setItems((current) => [...current, item]);
  }

  function removeItem(id: string) {
    setItems((current) => withOpenRow(current.filter((item) => item.id !== id)));
  }

  const open = items.filter((item) => !item.completed);
  const done = items.filter((item) => item.completed);
  const filled = items.filter((item) => !isBlank(item));

  return (
    <div>
      <PageTitle
        aside={
          <span className="pb-0.5 text-sm text-ink-2">
            {buildTodoSummary(filled.filter((item) => item.completed).length, filled.length, lang)}
          </span>
        }
      >
        {title}
      </PageTitle>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-sm text-ink-2">{description}</p>
        <SaveIndicator status={status} labels={messages.autosave} onRetry={retry} />
      </div>

      {conflict ? (
        <div className="mb-4">
          <ErrorNote
            action={
              <button type="button" onClick={loadLatest} className={cn(buttonStyles.soft, "bg-surface")}>
                {messages.todo.loadLatest}
              </button>
            }
          >
            {messages.todo.conflict}
          </ErrorNote>
        </div>
      ) : null}

      <div className="rounded-3xl border border-line bg-surface">
        {open.map((item, index) => (
          <div key={item.id} className={cn("flex items-start gap-1 py-2 pl-2 pr-4", index > 0 && "border-t border-line")}>
            <button
              type="button"
              role="checkbox"
              aria-checked={false}
              aria-label={`${messages.todo.markDone} ${item.title || item.details}`}
              onClick={() => updateItem(item.id, { completed: true })}
              disabled={isBlank(item)}
              className="flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-40"
            >
              <CheckCircle done={false} />
            </button>
            <div className="min-w-0 flex-1">
              <input
                value={item.title}
                ref={(element) => {
                  if (element && focusIdRef.current === item.id) {
                    focusIdRef.current = null;
                    element.focus();
                  }
                }}
                onChange={(event) => updateItem(item.id, { title: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    addItem();
                  }
                }}
                placeholder={filled.length === 0 ? messages.todo.firstPlaceholder : messages.todo.nextPlaceholder}
                aria-label={messages.todo.titleLabel}
                className="h-10 w-full bg-transparent text-base font-medium"
              />
              <AutoTextarea
                value={item.details}
                onChange={(event) => updateItem(item.id, { details: event.target.value })}
                placeholder={messages.todo.detailPlaceholder}
                aria-label={messages.todo.detailLabel}
                minRows={1}
                className="min-h-10 py-2 leading-6 text-ink-2"
              />
            </div>
            <IconButton label={messages.todo.deleteAria} onClick={() => removeItem(item.id)} className="-mr-2 mt-0.5 text-ink-3">
              <Trash2 className="h-4 w-4" />
            </IconButton>
          </div>
        ))}
        <button
          type="button"
          onClick={addItem}
          className="flex h-14 w-full items-center gap-1 border-t border-line pl-2 pr-4 text-[15px] text-ink-2"
        >
          <span className="flex h-11 w-11 items-center justify-center">
            <Plus className="h-[22px] w-[22px]" />
          </span>
          {messages.todo.addItem}
        </button>
      </div>

      {done.length > 0 ? (
        <section className="mt-6">
          <button
            type="button"
            aria-expanded={showDone}
            onClick={() => setShowDone((current) => !current)}
            className="flex h-11 w-full items-center justify-between px-1 text-[13px] font-semibold text-ink-2"
          >
            {messages.todo.doneSection.replace("{count}", String(done.length))}
            <ChevronDown className={cn("h-5 w-5 transition", showDone && "rotate-180")} />
          </button>
          {showDone ? (
            <div className="rounded-3xl border border-line bg-surface">
              {done.map((item, index) => (
                <div key={item.id} className={cn("flex items-start gap-1 py-1 pl-2 pr-4", index > 0 && "border-t border-line")}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked
                    aria-label={`${messages.todo.markOpen} ${item.title || item.details}`}
                    onClick={() => updateItem(item.id, { completed: false })}
                    className="flex h-11 w-11 shrink-0 items-center justify-center"
                  >
                    <CheckCircle done />
                  </button>
                  <div className="min-w-0 flex-1 py-2.5">
                    <p className="break-words text-base text-ink-3 line-through">{item.title || item.details}</p>
                    {item.title && item.details ? (
                      <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-6 text-ink-3">{item.details}</p>
                    ) : null}
                  </div>
                  <IconButton label={messages.todo.deleteAria} onClick={() => removeItem(item.id)} className="-mr-2 mt-0.5 text-ink-3">
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
