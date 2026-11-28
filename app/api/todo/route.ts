import { NextResponse } from "next/server";
import { z } from "zod";

import { getGlobalTodos, saveGlobalTodos, TodoVersionConflictError } from "@/lib/server/queries";

const TODO_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const todoSchema = z.object({
  baseVersion: z.number().int().min(0),
  items: z
    .array(
      z.object({
        // Same rule as db/migrations/003_todo_uuid_ids.sql (any UUID-shaped id).
        id: z.string().regex(TODO_ID_PATTERN),
        title: z.string().default(""),
        details: z.string().default(""),
        completed: z.boolean(),
      }),
    )
    .refine((items) => new Set(items.map((item) => item.id)).size === items.length, "Duplicate todo ids."),
});

export async function GET() {
  return NextResponse.json(await getGlobalTodos());
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = todoSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please submit valid todo items." }, { status: 400 });
  }

  try {
    const version = await saveGlobalTodos(parsed.data.items, parsed.data.baseVersion);
    return NextResponse.json({ success: true, version });
  } catch (error) {
    if (error instanceof TodoVersionConflictError) {
      return NextResponse.json(
        { message: error.message, conflict: true, ...(await getGlobalTodos()) },
        { status: 409 },
      );
    }

    throw error;
  }
}
