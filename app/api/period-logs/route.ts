import { NextResponse } from "next/server";

import { createPeriodLog, listPeriodLogs } from "@/lib/server/queries";
import { periodRangeSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json({ periodLogs: await listPeriodLogs() });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = periodRangeSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please enter a valid period range." }, { status: 400 });
  }

  const periodLog = await createPeriodLog(parsed.data);

  return NextResponse.json({ success: true, periodLog });
}
