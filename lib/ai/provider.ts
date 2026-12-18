import { z } from "zod";

export type AiProviderKind = "openai" | "gemini";

export type AiErrorCode =
  | "MISSING_API_KEY"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "ABORTED"
  | "INVALID_JSON"
  | "EMPTY_RESPONSE"
  | "SCHEMA_VALIDATION_FAILED"
  | "UPSTREAM_ERROR";

export class AiProviderError extends Error {
  readonly code: AiErrorCode;
  readonly status: number;

  constructor(code: AiErrorCode, message: string, status = 502) {
    super(message);
    this.name = "AiProviderError";
    this.code = code;
    this.status = status;
  }
}

export interface AiRuntimeConfig {
  provider: AiProviderKind | null;
  model: string | null;
  apiKey: string | null;
}

export function getAiRuntimeConfig(
  env: Record<string, string | undefined> = process.env
): AiRuntimeConfig {
  const preferred = (env.AI_PROVIDER ?? "auto").toLowerCase();
  const openaiKey = env.OPENAI_API_KEY?.trim() || null;
  const geminiKey = env.GEMINI_API_KEY?.trim() || null;

  if (preferred === "openai") {
    return {
      provider: openaiKey ? "openai" : null,
      model: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      apiKey: openaiKey,
    };
  }

  if (preferred === "gemini") {
    return {
      provider: geminiKey ? "gemini" : null,
      model: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
      apiKey: geminiKey,
    };
  }

  if (openaiKey) {
    return {
      provider: "openai",
      model: env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      apiKey: openaiKey,
    };
  }

  if (geminiKey) {
    return {
      provider: "gemini",
      model: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
      apiKey: geminiKey,
    };
  }

  return { provider: null, model: null, apiKey: null };
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

export interface CallStructuredAiOptions<TSchema extends z.ZodTypeAny> {
  systemPrompt: string;
  userPrompt: string;
  schema: TSchema;
  timeoutMs?: number;
  signal?: AbortSignal;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
}

export async function callStructuredAi<TSchema extends z.ZodTypeAny>({
  systemPrompt,
  userPrompt,
  schema,
  timeoutMs = 25_000,
  signal,
  env = process.env,
  fetchImpl = fetch,
}: CallStructuredAiOptions<TSchema>): Promise<{
  data: z.infer<TSchema>;
  provider: AiProviderKind;
  model: string;
}> {
  const config = getAiRuntimeConfig(env);
  if (!config.provider || !config.apiKey || !config.model) {
    throw new AiProviderError(
      "MISSING_API_KEY",
      "No server-side AI API key is configured. Set OPENAI_API_KEY or GEMINI_API_KEY in .env.local to run live AI analysis.",
      503
    );
  }

  if (signal?.aborted) {
    throw new AiProviderError("ABORTED", "Analysis request was cancelled.", 499);
  }

  const controller = new AbortController();
  let timedOut = false;
  const onCallerAbort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", onCallerAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let rawText = "";

    if (config.provider === "openai") {
      const response = await fetchImpl(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${config.apiKey}`,
          },
          body: JSON.stringify({
            model: config.model,
            temperature: 0.2,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt },
            ],
          }),
          signal: controller.signal,
        }
      );

      if (response.status === 429) {
        throw new AiProviderError(
          "RATE_LIMIT",
          "AI provider rate limit exceeded. Please wait a moment and try again.",
          429
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new AiProviderError(
          "UPSTREAM_ERROR",
          "AI provider rejected the server API key. Check OPENAI_API_KEY in your environment configuration.",
          502
        );
      }
      if (!response.ok) {
        throw new AiProviderError(
          "UPSTREAM_ERROR",
          `AI provider request failed with HTTP ${response.status}.`,
          502
        );
      }

      const payload = (await response.json()) as {
        choices?: Array<{ message?: { content?: string | null } }>;
      };
      rawText = payload.choices?.[0]?.message?.content?.trim() ?? "";
    } else {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        config.model
      )}:generateContent?key=${encodeURIComponent(config.apiKey)}`;

      const response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: "user", parts: [{ text: userPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        throw new AiProviderError(
          "RATE_LIMIT",
          "Gemini API rate limit exceeded. Please wait a moment and try again.",
          429
        );
      }
      if (response.status === 401 || response.status === 403) {
        throw new AiProviderError(
          "UPSTREAM_ERROR",
          "Gemini API rejected the server API key. Check GEMINI_API_KEY in your environment configuration.",
          502
        );
      }
      if (!response.ok) {
        throw new AiProviderError(
          "UPSTREAM_ERROR",
          `Gemini API request failed with HTTP ${response.status}.`,
          502
        );
      }

      const payload = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      rawText =
        payload.candidates?.[0]?.content?.parts
          ?.map((p) => p.text ?? "")
          .join("")
          .trim() ?? "";
    }

    if (!rawText) {
      throw new AiProviderError(
        "EMPTY_RESPONSE",
        "The AI model returned an empty response. Please retry.",
        502
      );
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(stripMarkdownFences(rawText));
    } catch {
      throw new AiProviderError(
        "INVALID_JSON",
        "The AI model returned malformed JSON that could not be parsed safely.",
        502
      );
    }

    const validated = schema.safeParse(parsedJson);
    if (!validated.success) {
      throw new AiProviderError(
        "SCHEMA_VALIDATION_FAILED",
        "The AI response did not match the required brief schema.",
        502
      );
    }

    return {
      data: validated.data,
      provider: config.provider,
      model: config.model,
    };
  } catch (error) {
    if (error instanceof AiProviderError) {
      throw error;
    }
    if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
      if (signal?.aborted && !timedOut) {
        throw new AiProviderError(
          "ABORTED",
          "Analysis request was cancelled.",
          499
        );
      }
      throw new AiProviderError(
        "TIMEOUT",
        "The AI analysis request timed out. Please retry.",
        504
      );
    }
    throw new AiProviderError(
      "UPSTREAM_ERROR",
      error instanceof Error && error.message
        ? `AI analysis error: ${error.message}`
        : "Unable to reach the AI provider.",
      502
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onCallerAbort);
  }
}
