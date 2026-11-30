import { z } from "zod";

import { env } from "@/lib/env";
import { generateJson } from "@/lib/server/agy";

// Gemini via the agy CLI (subscription quota, no API key). Model names are agy's (`agy models`).
const DEFAULT_GEMINI_MODELS = ["gemini-3.8-flash-low", "gemini-4-neon-low"] as const;
const GEMINI_MODELS = (env.GEMINI_MODELS?.split(",") ?? [env.GEMINI_MODEL ?? ""])
  .map((item) => item.trim())
  .filter(Boolean);
const GEMINI_MODEL_POOL = GEMINI_MODELS.length > 0 ? GEMINI_MODELS : [...DEFAULT_GEMINI_MODELS];
// Per model. Two models must fit inside the browser's 45 s estimate timeout.
const GEMINI_TIMEOUT_MS = env.GEMINI_TIMEOUT_MS ?? 20000;
const SYSTEM = "You are a calorie estimation backend. Reply with a single JSON object only: no markdown, no extra text.";
// Only used to group these calls in agy's history; every call is still a fresh conversation.
const AGY_PROJECT = "local-life-app";

/**
 * Sends the prompt to each configured model in turn and returns the first
 * result that matches `schema`. agy checks it against the JSON Schema first
 * (the model can correct itself within the call), then zod checks it again.
 * A model that still has no valid result is treated like a failed model.
 */
export async function runGeminiJson<T extends z.ZodTypeAny>(prompt: string, schema: T): Promise<z.infer<T>> {
  // io: "output" makes fields with a zod default required, so the model has to answer them
  // (null counts). With "input" it could skip them and zod would silently fill in the default,
  // e.g. a fitness formula would be cached with secondsPerRep: null. It also sets
  // additionalProperties: false, so prompts must not ask for fields missing from the zod schema.
  const jsonSchema = z.toJSONSchema(schema, { io: "output" });
  const failures: string[] = [];

  for (const model of GEMINI_MODEL_POOL) {
    try {
      // retries: 0 — no valid result moves on to the next model instead (keeps the worst case inside the timeout).
      const { data } = await generateJson(prompt, {
        system: SYSTEM,
        schema: jsonSchema,
        model,
        timeoutS: Math.max(1, Math.round(GEMINI_TIMEOUT_MS / 1000)),
        project: AGY_PROJECT,
        retries: 0,
      });
      const parsed = schema.safeParse(data);

      if (!parsed.success) {
        throw new Error(`Unexpected response shape: ${parsed.error.issues[0]?.message ?? "invalid"}`);
      }

      return parsed.data;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${model}: ${message}`);
    }
  }

  throw new Error(`All Gemini models failed. ${failures.join(" | ")}`);
}
