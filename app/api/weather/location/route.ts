import { NextResponse } from "next/server";
import { z } from "zod";

import { saveWeatherLocation } from "@/lib/server/queries";
import { roundCoordinate } from "@/lib/server/weather";

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** PUT /api/weather/location {name, latitude, longitude}: coordinates are stored rounded (~1 km). */
export async function PUT(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid place." }, { status: 400 });
  }

  await saveWeatherLocation({
    name: parsed.data.name,
    latitude: roundCoordinate(parsed.data.latitude),
    longitude: roundCoordinate(parsed.data.longitude),
  });

  return NextResponse.json({ success: true });
}
