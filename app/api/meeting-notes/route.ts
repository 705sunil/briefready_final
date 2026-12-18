import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { MEETING_NOTES_SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { AiProviderError, callStructuredAi, getAiRuntimeConfig } from "@/lib/ai/provider";
import { MeetingNotesAiSchema } from "@/lib/ai/schemas";
import { checkRateLimit } from "@/lib/rate-limit";
import { analyzeMeetingNotesWithDemoRules } from "@/lib/workspace-tools";

const MeetingNotesBodySchema = z.object({
  notesText: z.string().min(10).max(15_000),
  mode: z.enum(["auto", "ai", "demo"]).default("auto"),
});

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rate = checkRateLimit(`notes:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please wait before analyzing more notes." },
      { status: 429 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = MeetingNotesBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Paste at least 10 characters of meeting notes (max 15,000)." },
      { status: 400 }
    );
  }

  const { notesText, mode } = parsed.data;
  const aiCfg = getAiRuntimeConfig();
  const shouldUseAi = mode === "ai" || (mode === "auto" && Boolean(aiCfg.provider && aiCfg.apiKey));

  if (shouldUseAi) {
    try {
      const result = await callStructuredAi({
        systemPrompt: MEETING_NOTES_SYSTEM_PROMPT,
        userPrompt: `MEETING NOTES:\n${notesText}`,
        schema: MeetingNotesAiSchema,
        signal: req.signal,
      });

      return NextResponse.json({
        analysis: {
          id: `notes-ai-${Date.now()}`,
          notesText,
          analyzedAt: new Date().toISOString(),
          sourceMode: "ai",
          decisions: result.data.decisions,
          actionItems: result.data.action_items,
          newRequirements: result.data.new_requirements,
          pendingQuestions: result.data.pending_questions,
        },
      });
    } catch (error) {
      if (error instanceof AiProviderError) {
        return NextResponse.json({ error: error.message, code: error.code }, { status: error.code === "MISSING_API_KEY" ? 503 : error.status });
      }
      return NextResponse.json({ error: "AI meeting notes analysis failed." }, { status: 502 });
    }
  }

  const analysis = analyzeMeetingNotesWithDemoRules(notesText);
  return NextResponse.json({ analysis });
}
