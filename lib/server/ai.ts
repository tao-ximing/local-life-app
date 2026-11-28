import type { z } from "zod";

import { env } from "@/lib/env";

const DEFAULT_GEMINI_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3-flash-preview",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-2.0-flash",
] as const;
const GEMINI_MODELS = (env.GEMINI_MODELS?.split(",") ?? [env.GEMINI_MODEL ?? ""])
  .map((item) => item.trim())
  .filter(Boolean);
const GEMINI_MODEL_POOL = GEMINI_MODELS.length > 0 ? GEMINI_MODELS : [...DEFAULT_GEMINI_MODELS];
const GEMINI_TIMEOUT_MS = env.GEMINI_TIMEOUT_MS ?? 8000;
const GEMINI_API_KEY = env.GEMINI_API_KEY ?? env.GOOGLE_API_KEY;

function extractJsonObject(input: string) {
  const trimmed = input
    .split(/\r?\n/)
    .filter((line) => line.trim() && !line.includes("Loaded cached credentials"))
    .join("\n")
    .trim();

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Gemini did not return JSON.");
  }

  return trimmed.slice(firstBrace, lastBrace + 1);
}

/**
 * Sends the prompt to each configured model in turn and returns the first reply
 * that parses as JSON *and* matches `schema`. A model that answers with the
 * wrong shape is treated like a failed model.
 */
export async function runGeminiJson<T extends z.ZodTypeAny>(prompt: string, schema: T): Promise<z.infer<T>> {
  const failures: string[] = [];

  for (const model of GEMINI_MODEL_POOL) {
    try {
      const stdout = await runGeminiViaApi(prompt, model);
      const parsed = schema.safeParse(JSON.parse(extractJsonObject(stdout)));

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

function buildGenerationConfig(model: string) {
  if (model.startsWith("gemini-3")) {
    return {
      responseMimeType: "application/json",
      thinkingConfig: {
        thinkingLevel: "minimal",
      },
    };
  }

  if (model.startsWith("gemini-2.5")) {
    return {
      responseMimeType: "application/json",
      thinkingConfig: {
        thinkingBudget: 0,
      },
    };
  }

  return {
    responseMimeType: "application/json",
  };
}

async function runGeminiViaApi(prompt: string, model: string) {
  if (!GEMINI_API_KEY) {
    throw new Error("Gemini API key is not configured.");
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, GEMINI_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: buildGenerationConfig(model),
        }),
        signal: controller.signal,
      },
    );

    const payload = (await response.json().catch(() => null)) as
      | {
          candidates?: Array<{
            content?: {
              parts?: Array<{ text?: string }>;
            };
          }>;
          error?: { message?: string };
        }
      | null;

    if (!response.ok) {
      throw new Error(payload?.error?.message || `Gemini API request failed with status ${response.status}.`);
    }

    const text = payload?.candidates
      ?.flatMap((candidate) => candidate.content?.parts ?? [])
      .map((part) => part.text ?? "")
      .join("\n")
      .trim();

    if (!text) {
      throw new Error("Gemini API did not return any text.");
    }

    return text;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Gemini API request timed out.");
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
