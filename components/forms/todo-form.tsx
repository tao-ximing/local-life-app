"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import type { TodoItem } from "@/lib/types";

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

export function TodoForm({ initialItems, initialVersion }: { initialItems: TodoItem[]; initialVersion: number }) {
  const router = useRouter();
  const { messages } = useLanguage();
  const [items, setItems] = useState<TodoItem[]>(() => (initialItems.length > 0 ? initialItems : [emptyItem(0)]));
  const [version, setVersion] = useState(initialVersion);
  const [error, setError] = useState("");
  // Newer list from another device, held until the user chooses to load it.
  const [serverState, setServerState] = useState<{ todos: TodoItem[]; version: number } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false); // synchronous guard against double taps
  const [isPending, startTransition] = useTransition();

  function loadServerState() {
    if (!serverState) {
      return;
    }

    setItems(serverState.todos.length > 0 ? serverState.todos : [emptyItem(0)]);
    setVersion(serverState.version);
    setServerState(null);
    setError("");
  }

  function updateItem(id: string, nextValue: Partial<TodoItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...nextValue } : item)),
    );
  }

  function addItem() {
    setItems((current) => [...current, emptyItem(current.length)]);
  }

  function removeItem(id: string) {
    setItems((current) => {
      const nextItems = current.filter((item) => item.id !== id);
      return nextItems.length > 0 ? nextItems : [emptyItem(0)];
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (savingRef.current) {
      return;
    }

    savingRef.current = true;
    setError("");
    setIsSaving(true);

    try {
      await save();
    } catch {
      setError(messages.todo.error);
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  async function save() {
    const response = await fetch("/api/todo", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        baseVersion: version,
        items: items.map((item) => ({
          id: item.id,
          title: item.title,
          details: item.details,
          completed: item.completed,
        })),
      }),
    });

    if (response.status === 409) {
      // Saved elsewhere in the meantime. Keep the local draft; let the user decide.
      const payload = (await response.json().catch(() => null)) as { todos?: TodoItem[]; version?: number } | null;

      if (payload?.todos && typeof payload.version === "number") {
        setServerState({ todos: payload.todos, version: payload.version });
      }

      setError(messages.todo.conflict);
      return;
    }

    if (!response.ok) {
      setError(messages.todo.error);
      return;
    }

    startTransition(() => {
      router.push("/calendar");
      router.refresh();
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-3">
        {items.map((item, index) => (
          <div key={item.id} className="app-card rounded-[24px] p-4">
            <div className="flex items-start gap-3">
              <input
                type="checkbox"
                checked={item.completed}
                onChange={(event) => updateItem(item.id, { completed: event.target.checked })}
                className="mt-1 h-5 w-5 rounded border-[var(--app-line)] text-[var(--app-primary)] focus:ring-[var(--app-primary)]"
              />
              <div className="flex-1 space-y-3">
                <input
                  value={item.title}
                  onChange={(event) => updateItem(item.id, { title: event.target.value, sortOrder: index })}
                  placeholder={index === 0 ? messages.todo.firstPlaceholder : messages.todo.nextPlaceholder}
                  className="w-full border-none bg-transparent text-sm font-medium text-[var(--app-text)] placeholder:text-[var(--app-muted)]/45"
                />
                <textarea
                  value={item.details}
                  onChange={(event) => updateItem(item.id, { details: event.target.value })}
                  placeholder={messages.todo.detailPlaceholder}
                  className="min-h-20 w-full resize-none border-none bg-transparent text-sm leading-6 text-[var(--app-muted)] placeholder:text-[var(--app-muted)]/45"
                />
              </div>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="rounded-full p-2 text-[var(--app-muted)] transition hover:bg-rose-50 hover:text-rose-500"
                aria-label={messages.todo.deleteAria}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={addItem}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--app-primary)]/40 bg-white/70 px-4 py-3 text-sm font-medium text-[var(--app-primary-deep)] transition hover:bg-[var(--app-primary)]/8"
      >
        <Plus className="h-4 w-4" />
        {messages.todo.addItem}
      </button>

      {error ? (
        <div className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">
          <p>{error}</p>
          {serverState ? (
            <button
              type="button"
              onClick={loadServerState}
              className="mt-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-rose-600 ring-1 ring-rose-200"
            >
              {messages.todo.loadLatest}
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={isPending || isSaving}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending || isSaving ? messages.todo.saving : messages.todo.save}
      </button>
    </form>
  );
}
