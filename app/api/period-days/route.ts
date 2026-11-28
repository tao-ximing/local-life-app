import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { PeriodTooLongError, setPeriodDay } from "@/lib/server/queries";

const schema = z.object({
  date: z.string().refine(isValidDateKey),
  on: z.boolean(),
});

/** Marks or unmarks one day as a period day (see setPeriodDay). */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid day." }, { status: 400 });
  }

  try {
    await setPeriodDay(parsed.data.date, parsed.data.on);
  } catch (error) {
    if (error instanceof PeriodTooLongError) {
      return NextResponse.json({ code: "too_long" }, { status: 409 });
    }

    throw error;
  }

  return NextResponse.json({ success: true });
}
