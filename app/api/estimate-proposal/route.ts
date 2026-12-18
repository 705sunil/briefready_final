import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ESTIMATION_PROPOSAL_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError, callStructuredAi, getAiRuntimeConfig } from "@/lib/ai/provider";
import { EstimationProposalAiSchema } from "@/lib/ai/schemas";
import {
  buildStructuredEstimateAndProposal,
  mapAiEstimationAndProposal,
} from "@/lib/estimation-proposal-engine";
import { checkRateLimit } from "@/lib/rate-limit";
import type { ProjectBrief } from "@/types/brief";

const EstimateProposalBodySchema = z.object({
  brief: z.object({
    id: z.string().min(1),
    briefTitle: z.string().min(1),
    executiveSummary: z.string(),
    projectObjective: z.string(),
    targetAudience: z.string(),
    projectCategory: z.string(),
    confirmedRequirements: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        sourceQuote: z.string().nullable(),
        evidenceStatus: z.enum(["verified", "unverified"]),
      })
    ),
    unclearInformation: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
    missingDecisions: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
    contradictionsDetected: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
    deliverablesChecklist: z
      .array(z.object({ id: z.string(), text: z.string(), completed: z.boolean() }))
      .default([]),
    readinessChecklist: z
      .array(
        z.object({
          key: z.string(),
          label: z.string(),
          completed: z.boolean(),
          confirmedBy: z.enum(["request", "user", "pending"]),
          evidenceNote: z.string(),
        })
      )
      .default([]),
    assumptionsToConfirm: z
      .array(
        z.object({
          id: z.string(),
          feature: z.string(),
          rationale: z.string(),
          statusLabel: z.string(),
        })
      )
      .default([]),
    dependencies: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
    scopeRisks: z.array(z.record(z.string(), z.unknown())).default([]),
    recommendedNextSteps: z.array(z.object({ id: z.string(), text: z.string() })).default([]),
  }),
  pricing: z
    .object({
      currency: z.enum(["INR", "USD", "EUR", "GBP"]).default("INR"),
      pricingMode: z.enum(["hourly", "fixed"]).default("hourly"),
      rateAmount: z.number().min(0).max(10_000_000).nullable().default(null),
      contingencyPercent: z.number().min(0).max(100).default(15),
      effortUnit: z.enum(["hours", "days"]).default("hours"),
      hoursPerDay: z.number().min(1).max(24).default(6),
    })
    .optional(),
  mode: z.enum(["auto", "ai", "demo"]).default("auto"),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`est-prop:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before generating another proposal." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = EstimateProposalBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide a valid analyzed project brief to estimate and generate a proposal." },
      { status: 400 }
    );
  }

  const brief = parsed.data.brief as unknown as ProjectBrief;
  const pricing = parsed.data.pricing ?? {};
  const mode = parsed.data.mode;

  const aiCfg = getAiRuntimeConfig();
  const shouldUseAi =
    mode === "ai" || (mode === "auto" && Boolean(aiCfg.provider && aiCfg.apiKey));

  if (shouldUseAi) {
    try {
      const promptInput = {
        briefTitle: brief.briefTitle,
        projectCategory: brief.projectCategory,
        executiveSummary: brief.executiveSummary,
        projectObjective: brief.projectObjective,
        targetAudience: brief.targetAudience,
        confirmedRequirements: brief.confirmedRequirements.map((r) => r.text),
        deliverables: brief.deliverablesChecklist.map((d) => d.text),
        unclearInformation: brief.unclearInformation.map((u) => u.text),
        missingDecisions: brief.missingDecisions.map((m) => m.text),
        contradictions: brief.contradictionsDetected.map((c) => c.text),
        assumptionsToConfirm: brief.assumptionsToConfirm.map((a) => a.feature),
        dependencies: brief.dependencies.map((d) => d.text),
        readiness: brief.readinessChecklist.map((r) => ({
          key: r.key,
          completed: r.completed,
          note: r.evidenceNote,
        })),
      };

      const aiResult = await callStructuredAi({
        systemPrompt: ESTIMATION_PROPOSAL_SYSTEM_PROMPT,
        userPrompt: `Generate an indicative task breakdown, effort estimate, and client proposal strictly from this analyzed project brief:\n\n${JSON.stringify(
          promptInput,
          null,
          2
        )}`,
        schema: EstimationProposalAiSchema,
        signal: req.signal,
      });

      const result = mapAiEstimationAndProposal({
        payload: aiResult.data,
        brief,
        provider: aiResult.provider,
        pricing,
      });

      return NextResponse.json(result);
    } catch (error) {
      if (error instanceof AiProviderError) {
        return NextResponse.json(
          { error: error.message, code: error.code },
          { status: error.status }
        );
      }
      return NextResponse.json(
        { error: "AI estimation and proposal generation failed." },
        { status: 502 }
      );
    }
  }

  const result = buildStructuredEstimateAndProposal(brief, pricing);
  return NextResponse.json(result);
}
