import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { getCycleSettings, saveCycleSettings } from "@/lib/server/queries";

const cycleSchema = z.object({
  cycleLength: z.number().int().min(10).max(90),
  periodLength: z.number().int().min(1).max(14),
  lastPeriodStart: z.string().refine(isValidDateKey),
});

export async function GET() {
  return NextResponse.json({ cycleSettings: await getCycleSettings() });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = cycleSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Please enter a valid cycle length, period length, and date." },
      { status: 400 },
    );
  }

  await saveCycleSettings(parsed.data);

  return NextResponse.json({ success: true });
}
