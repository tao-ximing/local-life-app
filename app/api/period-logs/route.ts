import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { createPeriodLog, listPeriodLogs } from "@/lib/server/queries";

const periodLogSchema = z
  .object({
    startDate: z.string().refine(isValidDateKey),
    endDate: z.string().refine(isValidDateKey),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  })
  .refine(
    (value) => {
      const start = new Date(value.startDate);
      const end = new Date(value.endDate);
      const diff = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));

      return diff >= 0 && diff <= 14;
    },
    {
      message: "Period range must be between 1 and 15 days.",
      path: ["endDate"],
    },
  );

export async function GET() {
  return NextResponse.json({ periodLogs: await listPeriodLogs() });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = periodLogSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Please enter a valid period range." }, { status: 400 });
  }

  const periodLog = await createPeriodLog(parsed.data);

  return NextResponse.json({ success: true, periodLog });
}
