import { NextResponse } from "next/server";

import { getCycleSettings, saveCycleSettings } from "@/lib/server/queries";
import { cycleSettingsSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json({ cycleSettings: await getCycleSettings() });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = cycleSettingsSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        message:
          parsed.error.issues[0]?.message ?? "Please enter a valid cycle length, period length, and date.",
      },
      { status: 400 },
    );
  }

  await saveCycleSettings(parsed.data);

  return NextResponse.json({ success: true });
}
