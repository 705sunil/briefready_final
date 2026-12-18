import type { AnalysisModePreference, ProjectBrief, RequestClassification } from "@/types/brief";

export interface GenerateBriefInput {
  requestText: string;
}

export interface BriefGenerator {
  generate(input: GenerateBriefInput, signal?: AbortSignal): Promise<ProjectBrief>;
}

export class BriefValidationError extends Error {
  readonly classification?: RequestClassification;
  readonly headline?: string;
  readonly suggestion?: string;
  readonly examplePrompt?: string;

  constructor(
    message: string,
    details?: {
      classification?: RequestClassification;
      headline?: string;
      suggestion?: string;
      examplePrompt?: string;
    }
  ) {
    super(message);
    this.name = "BriefValidationError";
    this.classification = details?.classification;
    this.headline = details?.headline;
    this.suggestion = details?.suggestion;
    this.examplePrompt = details?.examplePrompt;
  }
}

export class AiServiceError extends Error {
  readonly code: string;
  readonly canFallbackToDemo: boolean;

  constructor(message: string, code = "AI_ERROR", canFallbackToDemo = true) {
    super(message);
    this.name = "AiServiceError";
    this.code = code;
    this.canFallbackToDemo = canFallbackToDemo;
  }
}

export async function generateProjectBrief(
  requestText: string,
  signal?: AbortSignal,
  mode: AnalysisModePreference = "auto"
): Promise<ProjectBrief> {
  const response = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestText, mode }),
    signal,
  });

  const payload = (await response.json().catch(() => ({}))) as {
    brief?: ProjectBrief;
    error?: string;
    code?: string;
    classification?: RequestClassification;
    headline?: string;
    suggestion?: string;
    examplePrompt?: string;
    canFallbackToDemo?: boolean;
  };

  if (!response.ok) {
    if (payload.code === "INVALID_PROJECT_REQUEST" || response.status === 422) {
      throw new BriefValidationError(
        payload.error || "Please enter a valid project request.",
        {
          classification: payload.classification,
          headline: payload.headline,
          suggestion: payload.suggestion,
          examplePrompt: payload.examplePrompt,
        }
      );
    }

    throw new AiServiceError(
      payload.error || `Analysis request failed (HTTP ${response.status}).`,
      payload.code || "API_ERROR",
      Boolean(payload.canFallbackToDemo ?? true)
    );
  }

  if (!payload.brief) {
    throw new AiServiceError("Server returned an empty analysis response.", "EMPTY_RESPONSE", true);
  }

  return payload.brief;
}
