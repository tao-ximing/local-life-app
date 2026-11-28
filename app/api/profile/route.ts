import { NextResponse } from "next/server";

import { getProfile, saveProfile } from "@/lib/server/queries";
import { profileSchema } from "@/lib/validation";

export async function GET() {
  return NextResponse.json({ profile: await getProfile() });
}

export async function PUT(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = profileSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "Please complete the profile fields in a valid format." },
      { status: 400 },
    );
  }

  await saveProfile(parsed.data);

  return NextResponse.json({ success: true });
}
