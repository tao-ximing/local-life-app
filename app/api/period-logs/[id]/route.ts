import { NextResponse } from "next/server";
import { z } from "zod";

import { deletePeriodLog, PeriodTooLongError, updatePeriodLog } from "@/lib/server/queries";
import { periodRangeSchema } from "@/lib/validation";

const paramsSchema = z.object({
  id: z.string().min(1),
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
  const parsedBody = periodRangeSchema.safeParse(body);

  if (!parsedBody.success) {
    return NextResponse.json({ message: "Please enter a valid period range." }, { status: 400 });
  }

  let periodLog;

  try {
    periodLog = await updatePeriodLog(parsedParams.data.id, parsedBody.data);
  } catch (error) {
    if (error instanceof PeriodTooLongError) {
      return NextResponse.json({ code: "too_long" }, { status: 409 });
    }

    throw error;
  }

  if (!periodLog) {
    return NextResponse.json({ message: "This period record no longer exists." }, { status: 404 });
  }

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
