import { NextResponse } from "next/server";

import { getLanguage } from "@/lib/server/i18n";
import { getWeatherLocation, searchPlaces } from "@/lib/server/weather";

/** GET /api/weather/search?q=<place name> → { places: [{name, detail, latitude, longitude}] } */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";

  if (query.length < 2 || query.length > 80) {
    return NextResponse.json({ places: [] });
  }

  try {
    const near = await getWeatherLocation();
    return NextResponse.json({ places: await searchPlaces(query, await getLanguage(), near) });
  } catch (error) {
    console.error("Place search failed:", error);
    return NextResponse.json({ message: "Place search failed." }, { status: 502 });
  }
}
