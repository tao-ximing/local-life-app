import { NextResponse } from "next/server";

import { createPeriodLog, listPeriodLogs, PeriodTooLongError } from "@/lib/server/queries";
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

  let periodLog;

  try {
    periodLog = await createPeriodLog(parsed.data);
  } catch (error) {
    if (error instanceof PeriodTooLongError) {
      // Merging with a touching or overlapping range would exceed the limit.
      return NextResponse.json({ code: "too_long" }, { status: 409 });
    }

    throw error;
  }

  return NextResponse.json({ success: true, periodLog });
}
