import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { getProfile, saveProfile } from "@/lib/server/queries";

const profileSchema = z.object({
  nickname: z.string().trim().min(1),
  birthday: z.string().refine(isValidDateKey).nullable(),
  heightCm: z.number().nullable(),
  weightKg: z.number().nullable(),
  city: z.string().trim().min(1),
});

export async function GET() {
  return NextResponse.json({ profile: await getProfile() });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = profileSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: "Please complete the profile fields in a valid format." },
      { status: 400 },
    );
  }

  await saveProfile(parsed.data);

  return NextResponse.json({ success: true });
}
