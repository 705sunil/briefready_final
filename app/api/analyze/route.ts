import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { mapAiPayloadToProjectBrief } from "@/lib/ai/mapper";
import { BRIEF_ANALYSIS_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError, callStructuredAi, getAiRuntimeConfig } from "@/lib/ai/provider";
import { AiAnalysisResponseSchema } from "@/lib/ai/schemas";
import { analyzeRequestWithDemoRules } from "@/lib/demo-brief-generator";
import { checkRateLimit } from "@/lib/rate-limit";
import { validateProjectRequest } from "@/lib/request-validator";

const AnalyzeRequestBodySchema = z.object({
  requestText: z.string(),
  mode: z.enum(["auto", "ai", "demo"]).default("auto"),
});

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "local-client";
  const rate = checkRateLimit(`analyze:${ip}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "Rate limit exceeded. Please wait before submitting another analysis.",
        code: "RATE_LIMIT",
        retryAfterSeconds: rate.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  const parsed = AnalyzeRequestBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Request body must include requestText.", code: "INVALID_BODY" },
      { status: 400 }
    );
  }

  const { requestText, mode } = parsed.data;

  // Phase 3: Strict request validation BEFORE sending to AI or demo analyzer
  const validation = validateProjectRequest(requestText);
  if (!validation.isProcessable) {
    return NextResponse.json(
      {
        code: "INVALID_PROJECT_REQUEST",
        classification: validation.classification,
        headline: validation.headline,
        error: validation.reason,
        suggestion: validation.suggestion,
        examplePrompt: validation.examplePrompt,
      },
      { status: 422 }
    );
  }

  const classification =
    validation.classification === "incomplete_valid_project_idea"
      ? "incomplete_valid_project_idea"
      : "valid_project_request";

  const aiConfig = getAiRuntimeConfig();
  const shouldUseAi =
    mode === "ai" || (mode === "auto" && Boolean(aiConfig.provider && aiConfig.apiKey));

  if (shouldUseAi) {
    try {
      const aiResult = await callStructuredAi({
        systemPrompt: BRIEF_ANALYSIS_SYSTEM_PROMPT,
        userPrompt: `Analyze this client project request verbatim:\n\n${requestText.trim()}`,
        schema: AiAnalysisResponseSchema,
        signal: req.signal,
      });

      const brief = mapAiPayloadToProjectBrief({
        payload: aiResult.data,
        originalRequestText: requestText.trim(),
        validationClassification: classification,
        contradictions: validation.contradictions,
        provider: aiResult.provider,
        model: aiResult.model,
      });

      return NextResponse.json({ brief });
    } catch (error) {
      // Phase 2 rule #9: Do NOT silently replace failed AI analysis with fake results.
      if (error instanceof AiProviderError) {
        return NextResponse.json(
          {
            code: error.code,
            error: error.message,
            canFallbackToDemo: true,
          },
          { status: error.status }
        );
      }

      return NextResponse.json(
        {
          code: "UPSTREAM_ERROR",
          error: "Live AI analysis failed unexpectedly. You can retry or switch explicitly to Local Demo Mode.",
          canFallbackToDemo: true,
        },
        { status: 502 }
      );
    }
  }

  // Explicit Local Demo Mode (or Auto when no AI API key is configured)
  const brief = analyzeRequestWithDemoRules(requestText, classification);
  return NextResponse.json({ brief });
}
