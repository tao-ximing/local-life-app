"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useLanguage } from "@/components/providers/language-provider";
import type { TodoItem } from "@/lib/types";

export function TodoForm({ initialItems }: { initialItems: TodoItem[] }) {
  const router = useRouter();
  const { messages } = useLanguage();
  const [draftIndex, setDraftIndex] = useState(1);
  const [items, setItems] = useState(() =>
    initialItems.length > 0
      ? initialItems
      : [{ id: "draft-todo-0", title: "", details: "", completed: false, sortOrder: 0 }],
  );
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  function updateItem(id: string, nextValue: Partial<TodoItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...nextValue } : item)),
    );
  }

  function addItem() {
    const nextId = `draft-todo-${draftIndex}`;
    setItems((current) => [
      ...current,
      { id: nextId, title: "", details: "", completed: false, sortOrder: current.length },
    ]);
    setDraftIndex((current) => current + 1);
  }

  function removeItem(id: string) {
    setItems((current) => {
      const nextItems = current.filter((item) => item.id !== id);
      return nextItems.length > 0
        ? nextItems
        : [{ id: "draft-todo-fallback", title: "", details: "", completed: false, sortOrder: 0 }];
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const response = await fetch("/api/todo", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items: items.map((item, index) => ({
          id: item.id,
          title: item.title,
          details: item.details,
          completed: item.completed,
          sortOrder: index,
        })),
      }),
    });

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

      {error ? <p className="rounded-2xl bg-rose-50 px-4 py-3 text-sm text-rose-500">{error}</p> : null}

      <button
        type="submit"
        disabled={isPending}
        className="soft-ring w-full rounded-2xl bg-[var(--app-primary)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[var(--app-primary-deep)] disabled:opacity-70"
      >
        {isPending ? messages.todo.saving : messages.todo.save}
      </button>
    </form>
  );
}
