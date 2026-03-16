import { env } from "@/lib/env";
import { getWeatherSnapshot, saveWeatherSnapshot } from "@/lib/server/queries";
import type { WeatherSnapshot } from "@/lib/types";

const WEATHER_CITY = env.WEATHER_CITY || "Melbourne";
const WEATHER_TIMEZONE = env.WEATHER_TIMEZONE || "Australia/Melbourne";
const MELBOURNE_COORDS = { latitude: -37.8136, longitude: 144.9631 };

function getTodayInTimezone(timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function weatherCodeToSummary(code: number, lang: "zh" | "en" = "zh") {
  const map: Record<number, [string, string]> = {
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

  const entry = map[code] ?? ["天气变化", "Changeable weather"];
  return lang === "zh" ? entry[0] : entry[1];
}

export async function fetchWeatherSnapshot(): Promise<WeatherSnapshot> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(MELBOURNE_COORDS.latitude));
  url.searchParams.set("longitude", String(MELBOURNE_COORDS.longitude));
  url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
  url.searchParams.set("forecast_days", "1");
  url.searchParams.set("timezone", WEATHER_TIMEZONE);

  const response = await fetch(url, {
    headers: {
      "User-Agent": "SproutLifeWeather/1.0",
    },
    cache: "no-store",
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

  const weatherDate = payload.daily?.time?.[0] ?? getTodayInTimezone(WEATHER_TIMEZONE);
  const summary = weatherCodeToSummary(payload.daily?.weather_code?.[0] ?? 0, "zh");

  return {
    city: WEATHER_CITY,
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

export async function getWeatherForCalendar() {
  const today = getTodayInTimezone(WEATHER_TIMEZONE);
  const cached = await getWeatherSnapshot();

  if (cached?.weatherDate === today) {
    return cached;
  }

  return refreshWeatherSnapshot().catch(() => cached);
}
