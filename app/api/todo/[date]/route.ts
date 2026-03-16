import { NextResponse } from "next/server";

import { getGlobalTodos, saveGlobalTodos } from "@/lib/server/queries";

export async function GET() {
  return NextResponse.json({ todos: await getGlobalTodos() });
}

export async function PUT(request: Request) {
  const body = (await request.json().catch(() => null)) as
    | { items?: Array<{ id: string; title: string; details: string; completed: boolean }> }
    | null;

  await saveGlobalTodos(body?.items ?? []);
  return NextResponse.json({ success: true });
}
