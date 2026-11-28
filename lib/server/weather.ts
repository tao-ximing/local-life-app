import location from "@/lib/app-location.json";
import { todayKey } from "@/lib/date";
import { getSavedWeatherLocation, getWeatherSnapshot, saveWeatherSnapshot } from "@/lib/server/queries";
import type { WeatherLocation, WeatherSnapshot } from "@/lib/types";

// The weather place is the user's choice (weather_location table); until one is
// chosen, the default city and coordinates in lib/app-location.json are used.
const WEATHER_TIMEOUT_MS = 5000;

const MOSTLY_CLOUDY = 103;

const WEATHER_TEXT: Record<number, [string, string]> = {
  0: ["晴朗", "Clear"],
  1: ["大致晴朗", "Mostly clear"],
  2: ["局部多云", "Partly cloudy"],
  3: ["阴天", "Overcast"],
  45: ["有雾", "Foggy"],
  48: ["有雾", "Foggy"],
  51: ["毛毛雨", "Drizzle"],
  53: ["小雨", "Light rain"],
  55: ["中雨", "Rain"],
  61: ["小雨", "Light rain"],
  63: ["中雨", "Rain"],
  65: ["大雨", "Heavy rain"],
  71: ["小雪", "Light snow"],
  73: ["降雪", "Snow"],
  75: ["大雪", "Heavy snow"],
  80: ["阵雨", "Showers"],
  81: ["阵雨", "Showers"],
  82: ["强阵雨", "Heavy showers"],
  95: ["雷暴", "Thunderstorm"],
  // Not a WMO code: our own step between "partly cloudy" and "overcast",
  // chosen from averaged cloud cover (see combineModels).
  [MOSTLY_CLOUDY]: ["多云", "Mostly cloudy"],
};
const FALLBACK_TEXT: [string, string] = ["天气变化", "Changeable weather"];

function weatherCodeToSummary(code: number, lang: "zh" | "en" = "zh") {
  const entry = WEATHER_TEXT[code] ?? FALLBACK_TEXT;
  return lang === "zh" ? entry[0] : entry[1];
}

export type WeatherKind = "clear" | "partly" | "cloudy" | "fog" | "rain" | "snow" | "storm";

function kindForCode(code: number): WeatherKind {
  if (code === MOSTLY_CLOUDY) return "cloudy";
  if (code <= 1) return "clear";
  if (code === 2) return "partly";
  if (code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 95) return "storm";
  if (code >= 51) return "rain";
  return "cloudy";
}

/** Which illustration fits a stored summary (snapshots keep the Chinese text, not the code). */
export function weatherKind(summary: string): WeatherKind {
  const entry = Object.entries(WEATHER_TEXT).find(([, pair]) => pair.includes(summary));
  return entry ? kindForCode(Number(entry[0])) : "cloudy";
}

/** Snapshots store the Chinese summary; show it in the page language. */
export function localizeWeatherSummary(summary: string, lang: "zh" | "en") {
  const entry = [...Object.values(WEATHER_TEXT), FALLBACK_TEXT].find((pair) => pair.includes(summary));
  return entry ? (lang === "zh" ? entry[0] : entry[1]) : summary;
}

/** Rounded to 2 decimals (~1 km): precise enough for weather, not a home address. */
export const roundCoordinate = (value: number) => Math.round(value * 100) / 100;

/** The place weather is shown for: the user's choice, or the built-in default. */
export async function getWeatherLocation(): Promise<WeatherLocation> {
  const saved = await getSavedWeatherLocation();
  return saved
    ? { ...saved, isDefault: false }
    : {
        name: location.city,
        latitude: roundCoordinate(location.latitude),
        longitude: roundCoordinate(location.longitude),
        isDefault: true,
      };
}

// Models differ a lot on cloud (e.g. ECMWF 37 % vs GFS 100 % for the same hour),
// and Open-Meteo's default picks one of them. We ask three and combine them.
const MODELS = ["ecmwf_ifs025", "gfs_seamless", "icon_seamless"] as const;

type ModelReading = {
  current: { temperature: number | null; code: number | null; cloud: number | null };
  daily: { date: string | null; code: number | null; max: number | null; min: number | null; cloud: number | null };
};

async function fetchModel(place: WeatherLocation, model: (typeof MODELS)[number]): Promise<ModelReading> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(place.latitude));
  url.searchParams.set("longitude", String(place.longitude));
  url.searchParams.set("current", "temperature_2m,weather_code,cloud_cover");
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min,cloud_cover_mean");
  url.searchParams.set("forecast_days", "1");
  // The place's own day for highs and lows.
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("models", model);

  const response = await fetch(url, {
    headers: { "User-Agent": "SproutLifeWeather/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Weather request (${model}) failed: ${response.status}`);
  }

  const payload = (await response.json()) as {
    current?: { temperature_2m?: number | null; weather_code?: number | null; cloud_cover?: number | null };
    daily?: {
      time?: string[];
      weather_code?: Array<number | null>;
      temperature_2m_max?: Array<number | null>;
      temperature_2m_min?: Array<number | null>;
      cloud_cover_mean?: Array<number | null>;
    };
  };

  return {
    current: {
      temperature: payload.current?.temperature_2m ?? null,
      code: payload.current?.weather_code ?? null,
      cloud: payload.current?.cloud_cover ?? null,
    },
    daily: {
      date: payload.daily?.time?.[0] ?? null,
      code: payload.daily?.weather_code?.[0] ?? null,
      max: payload.daily?.temperature_2m_max?.[0] ?? null,
      min: payload.daily?.temperature_2m_min?.[0] ?? null,
      cloud: payload.daily?.cloud_cover_mean?.[0] ?? null,
    },
  };
}

const present = (values: Array<number | null>) => values.filter((value): value is number => value !== null);
const mean = (values: Array<number | null>) => {
  const list = present(values);
  return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
};
const median = (values: Array<number | null>) => {
  const list = present(values).sort((left, right) => left - right);
  return list.length ? list[Math.floor((list.length - 1) / 2)] : null;
};

/**
 * One weather code from several models: if most models expect fog, rain, snow
 * or storms, the median of their codes; otherwise the sky from the average
 * cloud cover.
 */
export function combineModels(codes: Array<number | null>, clouds: Array<number | null>) {
  const middle = median(codes);

  if (middle !== null && middle >= 45) {
    return middle;
  }

  const cloud = mean(clouds);

  if (cloud === null) return middle ?? 0;
  if (cloud < 20) return 0;
  if (cloud < 40) return 1;
  if (cloud < 65) return 2;
  if (cloud < 88) return MOSTLY_CLOUDY;
  return 3;
}

export async function fetchWeatherSnapshot(place: WeatherLocation): Promise<WeatherSnapshot> {
  const results = await Promise.allSettled(MODELS.map((model) => fetchModel(place, model)));
  const readings = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));

  if (readings.length === 0) {
    throw new Error("All weather model requests failed.");
  }

  const currentCode = combineModels(
    readings.map((reading) => reading.current.code),
    readings.map((reading) => reading.current.cloud),
  );
  const dailyCode = combineModels(
    readings.map((reading) => reading.daily.code),
    readings.map((reading) => reading.daily.cloud),
  );
  const currentTemperature = mean(readings.map((reading) => reading.current.temperature));
  const round1 = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10);

  return {
    city: place.name,
    weatherDate: readings.find((reading) => reading.daily.date)?.daily.date ?? todayKey(),
    summary: weatherCodeToSummary(dailyCode, "zh"),
    temperatureLow: round1(mean(readings.map((reading) => reading.daily.min))),
    temperatureHigh: round1(mean(readings.map((reading) => reading.daily.max))),
    currentTemperature: round1(currentTemperature),
    currentSummary: currentTemperature === null ? null : weatherCodeToSummary(currentCode, "zh"),
    latitude: place.latitude,
    longitude: place.longitude,
    source: "Open-Meteo (ECMWF, GFS, ICON)",
    updatedAt: new Date().toISOString(),
  };
}

/** How long a fetched snapshot is reused before current conditions are fetched again. */
const FRESH_MS = 15 * 60 * 1000;

/**
 * Weather for the Today view: today's snapshot for the chosen place, refetched
 * when it is older than 15 minutes or was for another place. If the refresh
 * fails, the last snapshot for the same place is returned (callers compare
 * weatherDate with today before calling it today's weather), or null.
 */
export async function getWeatherForToday() {
  const place = await getWeatherLocation();
  const cached = await getWeatherSnapshot();
  const samePlace = cached !== null && cached.latitude === place.latitude && cached.longitude === place.longitude;

  if (
    samePlace &&
    cached.weatherDate === todayKey() &&
    Date.now() - new Date(cached.updatedAt).getTime() < FRESH_MS
  ) {
    // Same coordinates may have been saved under another name (e.g. "My location").
    return { ...cached, city: place.name };
  }

  try {
    const snapshot = await fetchWeatherSnapshot(place);
    await saveWeatherSnapshot(snapshot);
    return snapshot;
  } catch (error) {
    console.error("Weather refresh failed:", error);
    return samePlace ? { ...cached, city: place.name } : null;
  }
}

export type PlaceResult = { name: string; detail: string; latitude: number; longitude: number };

/** Place search for choosing the weather location (Open-Meteo geocoding; the query is all that is sent). */
export async function searchPlaces(
  name: string,
  lang: "zh" | "en",
  near?: { latitude: number; longitude: number },
): Promise<PlaceResult[]> {
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name);
  // Ask for more than we show, then keep the ones nearest the current place
  // ("Box Hill" should find Melbourne's before England's).
  url.searchParams.set("count", "30");
  url.searchParams.set("language", lang);
  url.searchParams.set("format", "json");

  const response = await fetch(url, {
    headers: { "User-Agent": "SproutLifeWeather/1.0" },
    cache: "no-store",
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Place search failed: ${response.status}`);
  }

  const payload = (await response.json()) as {
    results?: Array<{ name: string; admin1?: string; admin2?: string; country?: string; latitude: number; longitude: number }>;
  };

  const distance = (place: { latitude: number; longitude: number }) =>
    near ? Math.hypot(place.latitude - near.latitude, (place.longitude - near.longitude) * Math.cos((near.latitude * Math.PI) / 180)) : 0;

  return (payload.results ?? [])
    .map((place, rank) => ({ place, rank, distance: distance(place) }))
    .sort((left, right) => left.distance - right.distance || left.rank - right.rank)
    .slice(0, 8)
    .map(({ place }) => ({
      name: place.name,
      detail: [place.admin2, place.admin1, place.country].filter(Boolean).join(", "),
      latitude: roundCoordinate(place.latitude),
      longitude: roundCoordinate(place.longitude),
    }));
}
