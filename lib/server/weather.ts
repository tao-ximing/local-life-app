import location from "@/lib/app-location.json";
import { todayKey } from "@/lib/date";
import { getWeatherSnapshot, saveWeatherSnapshot } from "@/lib/server/queries";
import type { WeatherSnapshot } from "@/lib/types";

// City name, coordinates and timezone all come from lib/app-location.json
// (also read by scripts/update-weather.mjs), so they cannot drift apart.
const WEATHER_TIMEOUT_MS = 5000;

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
};
const FALLBACK_TEXT: [string, string] = ["天气变化", "Changeable weather"];

function weatherCodeToSummary(code: number, lang: "zh" | "en" = "zh") {
  const entry = WEATHER_TEXT[code] ?? FALLBACK_TEXT;
  return lang === "zh" ? entry[0] : entry[1];
}

/** Snapshots store the Chinese summary; show it in the page language. */
export function localizeWeatherSummary(summary: string, lang: "zh" | "en") {
  const entry = [...Object.values(WEATHER_TEXT), FALLBACK_TEXT].find((pair) => pair.includes(summary));
  return entry ? (lang === "zh" ? entry[0] : entry[1]) : summary;
}

export async function fetchWeatherSnapshot(): Promise<WeatherSnapshot> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(location.latitude));
  url.searchParams.set("longitude", String(location.longitude));
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", location.timezone);

  const response = await fetch(url, {
    headers: {
      "User-Agent": "SproutLifeWeather/1.0",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Weather request failed: ${response.status}`);
  }

  const payload = (await response.json()) as {
    daily?: {
      weather_code?: number[];
      temperature_2m_max?: number[];
      temperature_2m_min?: number[];
      time?: string[];
    };
  };

  const weatherDate = payload.daily?.time?.[0] ?? todayKey(location.timezone);
  const summary = weatherCodeToSummary(payload.daily?.weather_code?.[0] ?? 0, "zh");

  return {
    city: location.city,
    weatherDate,
    summary,
    temperatureLow: payload.daily?.temperature_2m_min?.[0] ?? null,
    temperatureHigh: payload.daily?.temperature_2m_max?.[0] ?? null,
    source: "Open-Meteo",
    updatedAt: new Date().toISOString(),
  };
}

export async function refreshWeatherSnapshot() {
  const snapshot = await fetchWeatherSnapshot();
  await saveWeatherSnapshot(snapshot);
  return snapshot;
}

/**
 * Today's weather, refreshed on demand. If the refresh fails, the latest cached
 * snapshot is returned; callers must compare weatherDate with today before
 * presenting it as today's weather.
 */
export async function getWeatherForCalendar() {
  const today = todayKey(location.timezone);
  const cached = await getWeatherSnapshot(location.city);

  if (cached?.weatherDate === today) {
    return cached;
  }

  return refreshWeatherSnapshot().catch((error) => {
    console.error("Weather refresh failed:", error);
    return cached;
  });
}
