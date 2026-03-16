import { NextResponse } from "next/server";
import { z } from "zod";

import { isValidDateKey } from "@/lib/date";
import { buildMediaReferences, runGeminiJson } from "@/lib/server/ai";
import { getProfile, listEntryMedia } from "@/lib/server/queries";
import { calculateAge, isBlankRecord } from "@/lib/utils";

const requestSchema = z.object({
  breakfast: z.string().default(""),
  lunch: z.string().default(""),
  dinner: z.string().default(""),
  snacks: z.string().default(""),
  notes: z.string().default(""),
});

function countFilledMeals(input: z.infer<typeof requestSchema>) {
  return [input.breakfast, input.lunch, input.dinner, input.snacks].filter((item) => item.trim()).length;
}

function clampDietRange(low: number, high: number, mealCount: number) {
  const safeLow = Math.max(0, Math.round(Math.min(low, high)));
  const safeHigh = Math.max(safeLow, Math.round(Math.max(low, high)));
  const center = Math.round((safeLow + safeHigh) / 2);
  const width = safeHigh - safeLow;
  const cap = Math.min(420, Math.max(160, Math.round(center * 0.22), mealCount * 110));

  if (width <= cap) {
    return { low: safeLow, high: safeHigh };
  }

  const nextLow = Math.max(0, Math.round(center - cap / 2));
  return {
    low: nextLow,
    high: Math.max(nextLow, nextLow + cap),
  };
}

function buildDietEstimateErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (message.includes("Gemini API key is not configured")) {
    return "\u8fd8\u6ca1\u6709\u914d\u7f6e Gemini API key\uff0c\u8bf7\u5728 .env.local \u91cc\u8bbe\u7f6e GEMINI_API_KEY \u540e\u91cd\u542f\u670d\u52a1\u3002";
  }

  if (message.includes("timed out")) {
    return "\u0047\u0065\u006d\u0069\u006e\u0069 API \u8bf7\u6c42\u8d85\u65f6\u4e86\uff0c\u8bf7\u7a0d\u540e\u518d\u8bd5\u4e00\u6b21\u3002";
  }

  return "\u0041\u0049\u9884\u6d4b\u5931\u8d25\u4e86\uff0c\u8bf7\u8fc7\u4e00\u4f1a\u513f\u518d\u70b9\u4e00\u6b21\u4f30\u7b97\u8bd5\u8bd5\u3002";
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ date: string }> },
) {
  const { date } = await params;

  if (!isValidDateKey(date)) {
    return NextResponse.json({ message: "Invalid date." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid diet payload." }, { status: 400 });
  }

  if (isBlankRecord(Object.values(parsed.data))) {
    return NextResponse.json({ message: "Please add some meal details first." }, { status: 400 });
  }

  const [profile, media] = await Promise.all([getProfile(), listEntryMedia(date, "diet")]);
  const age = calculateAge(profile.birthday);
  const origin = new URL(request.url).origin;
  const mediaRefs = buildMediaReferences(origin, media);
  const mealCount = countFilledMeals(parsed.data);

  try {
    const result = await runGeminiJson<{
      low: number;
      high: number;
      likely?: number;
      summary: string;
      method?: "ai";
    }>(`
Reply with a filled JSON object only. No markdown. No extra text.
Schema: {"low": number, "high": number, "likely": number, "summary": string, "method": "ai"}
Task: estimate today's total calorie range for one adult woman from this food log.
Profile: female, age ${age ?? "unknown"}, height ${profile.heightCm ?? "unknown"} cm, weight ${profile.weightKg ?? "unknown"} kg.
Food log:
- breakfast: ${parsed.data.breakfast || "none"}
- lunch: ${parsed.data.lunch || "none"}
- dinner: ${parsed.data.dinner || "none"}
- snacks: ${parsed.data.snacks || "none"}
- notes: ${parsed.data.notes || "none"}
Rules:
- Infer the most likely portion from the wording instead of using a worst-case restaurant portion by default.
- Treat phrases like "\u4e00\u70b9", "\u4e00\u4e9b", "\u51e0\u53e3", "\u534a\u4efd", "\u5c0f\u534a\u4efd", "3-4\u5757", "\u4e00\u7247", "\u534a\u7f50", "\u5269\u7684\u4e00\u70b9\u70b9" as explicitly small portions.
- Treat "\u65e0\u7cd6", "\u8131\u8102", "\u9ed1\u5496\u5561", "\u65e0\u7cd6\u53ef\u4e50" according to the wording and do not add hidden sugar.
- Use restaurant default portions only when the wording gives no quantity clues at all.
- Return a useful range around the most likely total, not an extreme safety buffer.
- Usually keep high-low within 10% to 25% of the likely total.
- Only exceed a 450 kcal total spread if the food log is genuinely very ambiguous.
- Output integers only.
Optional image references you may ignore: ${mediaRefs.length > 0 ? JSON.stringify(mediaRefs) : "[]"}
Output the JSON now.
    `.trim());

    const likely =
      typeof result.likely === "number" && Number.isFinite(result.likely)
        ? Math.round(result.likely)
        : null;
    const low = typeof result.low === "number" ? Math.round(result.low) : null;
    const high = typeof result.high === "number" ? Math.round(result.high) : null;

    if (low === null || high === null) {
      throw new Error("Gemini returned an invalid calorie range.");
    }

    const bounded = clampDietRange(
      likely !== null ? Math.min(low, likely) : low,
      likely !== null ? Math.max(high, likely) : high,
      mealCount,
    );

    return NextResponse.json({
      estimate: {
        low: bounded.low,
        high: bounded.high,
        summary: result.summary,
        method: "ai",
      },
    });
  } catch (error) {
    console.error("Diet AI estimate failed:", error);
    return NextResponse.json(
      {
        message: buildDietEstimateErrorMessage(error),
      },
      { status: 503 },
    );
  }
}
