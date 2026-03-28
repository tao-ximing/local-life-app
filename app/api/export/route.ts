import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { exportDailyRecords } from "@/lib/server/queries";

const exportSchema = z.object({
  from: z.string().refine(isValidDateKey, "Invalid start date."),
  to: z.string().refine(isValidDateKey, "Invalid end date."),
  diary: z.boolean().default(true),
  diet: z.boolean().default(true),
  fitness: z.boolean().default(true),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = exportSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid export parameters." }, { status: 400 });
  }

  const { from, to, diary, diet, fitness } = parsed.data;

  if (from > to) {
    return NextResponse.json({ message: "Start date must be before end date." }, { status: 400 });
  }

  const records = await exportDailyRecords(from, to, { diary, diet, fitness });

  const payload = {
    exportedAt: new Date().toISOString(),
    range: { from, to },
    include: { diary, diet, fitness },
    records,
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="sprout-life-${from}-to-${to}.json"`,
    },
  });
}
