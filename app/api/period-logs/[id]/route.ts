import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { deletePeriodLog, updatePeriodLog } from "@/lib/server/queries";

const paramsSchema = z.object({
  id: z.string().min(1),
});

const periodLogSchema = z
  .object({
    startDate: z.string().refine(isValidDateKey),
    endDate: z.string().refine(isValidDateKey),
  })
  .refine((value) => value.startDate <= value.endDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  });

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const parsedParams = paramsSchema.safeParse(await context.params);

  if (!parsedParams.success) {
    return NextResponse.json({ message: "Invalid period record id." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsedBody = periodLogSchema.safeParse(body);

  if (!parsedBody.success) {
    return NextResponse.json({ message: "Please enter a valid period range." }, { status: 400 });
  }

  const periodLog = await updatePeriodLog(parsedParams.data.id, parsedBody.data);

  return NextResponse.json({ success: true, periodLog });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const parsed = paramsSchema.safeParse(await context.params);

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid period record id." }, { status: 400 });
  }

  await deletePeriodLog(parsed.data.id);

  return NextResponse.json({ success: true });
}
