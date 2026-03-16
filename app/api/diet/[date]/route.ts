import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { getDiet, saveDiet } from "@/lib/server/queries";

const estimateSchema = z
  .object({
    low: z.number().int().nullable(),
    high: z.number().int().nullable(),
    summary: z.string().default(""),
    method: z.enum(["ai", "formula", "heuristic"]).nullable(),
  })
  .nullable()
  .optional();

const dietSchema = z.object({
  breakfast: z.string().default(""),
  lunch: z.string().default(""),
  dinner: z.string().default(""),
  snacks: z.string().default(""),
  notes: z.string().default(""),
  calorieEstimate: estimateSchema,
});

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  return NextResponse.json({ diet: await getDiet(date) });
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
  const parsed = dietSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please submit a valid diet log." }, { status: 400 });
  }

  await saveDiet(date, {
    breakfast: parsed.data.breakfast.trim(),
    lunch: parsed.data.lunch.trim(),
    dinner: parsed.data.dinner.trim(),
    snacks: parsed.data.snacks.trim(),
    notes: parsed.data.notes.trim(),
    calorieEstimate: parsed.data.calorieEstimate ?? null,
  });

  return NextResponse.json({ success: true });
}
