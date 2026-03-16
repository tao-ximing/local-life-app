import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_USERNAME: z.string().min(1),
  AUTH_PASSWORD: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GOOGLE_API_KEY: z.string().min(1).optional(),
  GEMINI_CLI_PATH: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  GEMINI_MODELS: z.string().min(1).optional(),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
  WEATHER_CITY: z.string().min(1).optional(),
  WEATHER_TIMEZONE: z.string().min(1).optional(),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_USERNAME: process.env.AUTH_USERNAME,
  AUTH_PASSWORD: process.env.AUTH_PASSWORD,
  SESSION_SECRET: process.env.SESSION_SECRET,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GOOGLE_API_KEY: process.env.GOOGLE_API_KEY,
  GEMINI_CLI_PATH: process.env.GEMINI_CLI_PATH,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  GEMINI_MODELS: process.env.GEMINI_MODELS,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
  WEATHER_CITY: process.env.WEATHER_CITY,
  WEATHER_TIMEZONE: process.env.WEATHER_TIMEZONE,
});
