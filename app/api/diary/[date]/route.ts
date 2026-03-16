import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { getDiary, saveDiary } from "@/lib/server/queries";

const diarySchema = z.object({
  title: z.string().default(""),
  content: z.string().default(""),
  mood: z.string().default(""),
  tags: z.array(z.string().trim()).default([]),
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  return NextResponse.json({ diary: await getDiary(date) });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = diarySchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please submit a valid diary record." }, { status: 400 });
  }

  await saveDiary(date, {
    title: parsed.data.title.trim(),
    content: parsed.data.content.trim(),
    mood: parsed.data.mood.trim(),
    tags: parsed.data.tags.map((item) => item.trim()).filter(Boolean),
  });

  return NextResponse.json({ success: true });
}
