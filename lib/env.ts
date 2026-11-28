import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  AUTH_USERNAME: z.string().min(1),
  AUTH_PASSWORD: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  GEMINI_MODEL: z.string().min(1).optional(),
  GEMINI_MODELS: z.string().min(1).optional(),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().positive().optional(),
});

export const env = envSchema.parse({
  DATABASE_URL: process.env.DATABASE_URL,
  AUTH_USERNAME: process.env.AUTH_USERNAME,
  AUTH_PASSWORD: process.env.AUTH_PASSWORD,
  SESSION_SECRET: process.env.SESSION_SECRET,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  GEMINI_MODELS: process.env.GEMINI_MODELS,
  GEMINI_TIMEOUT_MS: process.env.GEMINI_TIMEOUT_MS,
});
