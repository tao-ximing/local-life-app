import pg from "pg";

import location from "../lib/app-location.json" with { type: "json" };

const { Client } = pg;

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing.");
  process.exit(1);
}

const { city, timezone } = location;
const url = new URL("https://api.open-meteo.com/v1/forecast");
url.searchParams.set("latitude", String(location.latitude));
url.searchParams.set("longitude", String(location.longitude));
url.searchParams.set("daily", "weather_code,temperature_2m_max,temperature_2m_min");
url.searchParams.set("forecast_days", "1");
url.searchParams.set("timezone", timezone);

const codeMap = new Map([
  [0, "晴朗"],
  [1, "大致晴朗"],
  [2, "局部多云"],
  [3, "阴天"],
  [45, "有雾"],
  [48, "有雾"],
  [51, "毛毛雨"],
  [53, "小雨"],
  [55, "中雨"],
  [61, "小雨"],
  [63, "中雨"],
  [65, "大雨"],
  [71, "小雪"],
  [73, "降雪"],
  [75, "大雪"],
  [80, "阵雨"],
  [81, "阵雨"],
  [82, "强阵雨"],
  [95, "雷暴"],
]);

const response = await fetch(url, {
  headers: {
    "User-Agent": "SproutLifeWeather/1.0",
  },
  signal: AbortSignal.timeout(15000),
});

if (!response.ok) {
  console.error(`Weather request failed with status ${response.status}.`);
  process.exit(1);
}

const payload = await response.json();
const weatherDate =
  payload?.daily?.time?.[0] ??
  new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const summary = codeMap.get(payload?.daily?.weather_code?.[0] ?? 0) || "天气变化";
const temperatureLow = payload?.daily?.temperature_2m_min?.[0] ?? null;
const temperatureHigh = payload?.daily?.temperature_2m_max?.[0] ?? null;

const client = new Client({ connectionString: process.env.DATABASE_URL });

try {
  await client.connect();
  await client.query(
    `
      INSERT INTO weather_snapshots (
        weather_date,
        city,
        summary,
        temperature_low,
        temperature_high,
        source,
        updated_at
      )
      VALUES ($1, $2, $3, $4, $5, 'Open-Meteo', NOW())
      ON CONFLICT (weather_date)
      DO UPDATE SET
        city = EXCLUDED.city,
        summary = EXCLUDED.summary,
        temperature_low = EXCLUDED.temperature_low,
        temperature_high = EXCLUDED.temperature_high,
        source = EXCLUDED.source,
        updated_at = NOW()
    `,
    [weatherDate, city, summary, temperatureLow, temperatureHigh],
  );
  console.log(`Weather updated for ${weatherDate}.`);
} finally {
  await client.end();
}
