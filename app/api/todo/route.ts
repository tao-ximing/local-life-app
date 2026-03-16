import { NextResponse } from "next/server";
import { z } from "zod";

import { getGlobalTodos, saveGlobalTodos } from "@/lib/server/queries";

const todoSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().default(""),
      details: z.string().default(""),
      completed: z.boolean(),
      sortOrder: z.number().int().optional(),
    }),
  ),
});

export async function GET() {
  return NextResponse.json({ todos: await getGlobalTodos() });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = todoSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please submit valid todo items." }, { status: 400 });
  }

  await saveGlobalTodos(parsed.data.items);
  return NextResponse.json({ success: true });
}
