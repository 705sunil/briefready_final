import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { SCOPE_DIFF_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError, callStructuredAi, getAiRuntimeConfig } from "@/lib/ai/provider";
import { ScopeDiffAiSchema } from "@/lib/ai/schemas";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateProjectRequest } from "@/lib/request-validator";
import {
  analyzeScopeDiffWithDemoRules,
  mapAiScopeDiffToReport,
} from "@/lib/scope-diff-engine";

const ScopeDiffBodySchema = z.object({
  originalRequestText: z.string().min(5).max(20_000),
  revisedRequestText: z.string().min(1).max(15_000),
  baselineSource: z.enum(["original-request", "approved-brief"]).default("original-request"),
  mode: z.enum(["auto", "ai", "demo"]).default("auto"),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`diff:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before running another comparison." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ScopeDiffBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide both a valid baseline and revised client request (up to 15,000 chars)." },
      { status: 400 }
    );
  }

  const { originalRequestText, revisedRequestText, baselineSource, mode } = parsed.data;
  const validation = validateProjectRequest(revisedRequestText);
  if (!validation.isProcessable) {
    return NextResponse.json(
      {
        code: "INVALID_PROJECT_REQUEST",
        classification: validation.classification,
        headline: validation.headline,
        error: validation.reason,
        suggestion: validation.suggestion,
      },
      { status: 422 }
    );
  }

  const trimmedBaseline = originalRequestText.trim();
  const trimmedRevised = revisedRequestText.trim();

  // Identical requests do not need an AI call—handle deterministically & honestly
  if (
    trimmedBaseline.replace(/\s+/g, " ").toLowerCase() ===
    trimmedRevised.replace(/\s+/g, " ").toLowerCase()
  ) {
    const diff = analyzeScopeDiffWithDemoRules(
      trimmedBaseline,
      trimmedRevised,
      baselineSource
    );
    return NextResponse.json({ diff });
  }

  const aiCfg = getAiRuntimeConfig();
  const shouldUseAi = mode === "ai" || (mode === "auto" && Boolean(aiCfg.provider && aiCfg.apiKey));

  if (shouldUseAi) {
    try {
      const result = await callStructuredAi({
        systemPrompt: SCOPE_DIFF_SYSTEM_PROMPT,
        userPrompt: `BASELINE SOURCE (${baselineSource}):\n${trimmedBaseline}\n\nREVISED REQUEST:\n${trimmedRevised}`,
        schema: ScopeDiffAiSchema,
        signal: req.signal,
      });

      const diff = mapAiScopeDiffToReport({
        payload: result.data,
        baselineText: trimmedBaseline,
        revisedRequestText: trimmedRevised,
        baselineSource,
        provider: result.provider,
      });

      return NextResponse.json({ diff });
    } catch (error) {
      if (error instanceof AiProviderError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
      }
      return NextResponse.json({ error: "AI scope comparison failed." }, { status: 502 });
    }
  }

  const diff = analyzeScopeDiffWithDemoRules(
    trimmedBaseline,
    trimmedRevised,
    baselineSource
  );
  return NextResponse.json({ diff });
}
