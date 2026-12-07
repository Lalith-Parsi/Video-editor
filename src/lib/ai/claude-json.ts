import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import type { Database } from "@/lib/supabase/database.types";
import {
  CLAUDE_MODEL,
  SERVER_SIDE_FALLBACK_BETA,
  claude,
  claudeAvailable,
} from "./claude";
import { logAiCall, withinRateLimit } from "./usage";

export type ClaudeJsonResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      reason:
        | "unavailable"
        | "rate_limited"
        | "refusal"
        | "max_tokens"
        | "invalid_output"
        | "error";
    };

export type ClaudeImage = {
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  base64: string;
};

/**
 * One structured-output Claude call for an AI feature: checks credentials and the per-user
 * hourly limit, uses claude-sonnet-5-5 with adaptive thinking, the given effort, a JSON schema
 * (validated again with zod), server-side refusal fallbacks, and logs tokens/latency to ai_calls.
 * Never throws: callers fall back to rule-based output when ok is false.
 */
export async function claudeJson<T>(opts: {
  supabase: SupabaseClient<Database>;
  userId: string;
  feature: string;
  system: string;
  prompt: string;
  images?: ClaudeImage[];
  schema: Record<string, unknown>; // JSON schema (additionalProperties: false, required set)
  validate: z.ZodType<T>;
  effort: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<ClaudeJsonResult<T>> {
  if (!claudeAvailable()) return { ok: false, reason: "unavailable" };
  if (!(await withinRateLimit(opts.supabase, opts.userId)))
    return { ok: false, reason: "rate_limited" };

  const started = Date.now();
  const log = (
    ok: boolean,
    extra: { input?: number; output?: number; error?: string } = {},
  ) =>
    logAiCall(opts.supabase, {
      userId: opts.userId,
      feature: opts.feature,
      model: CLAUDE_MODEL,
      inputTokens: extra.input,
      outputTokens: extra.output,
      durationMs: Date.now() - started,
      ok,
      error: extra.error,
    });

  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...(opts.images ?? []).map((img): Anthropic.Beta.BetaContentBlockParam => ({
      type: "image",
      source: { type: "base64", media_type: img.mediaType, data: img.base64 },
    })),
    { type: "text", text: opts.prompt },
  ];

  try {
    const response = await claude().beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: opts.maxTokens ?? 8000,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: {
        effort: opts.effort,
        format: { type: "json_schema", schema: opts.schema },
      },
      system: opts.system,
      messages: [{ role: "user", content }],
    });
    const usage = {
      input: response.usage.input_tokens,
      output: response.usage.output_tokens,
    };

    if (
      response.stop_reason === "refusal" ||
      response.stop_reason === "max_tokens"
    ) {
      await log(false, { ...usage, error: response.stop_reason });
      return { ok: false, reason: response.stop_reason };
    }
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") {
      await log(false, { ...usage, error: "no_text" });
      return { ok: false, reason: "invalid_output" };
    }
    const parsed = opts.validate.safeParse(JSON.parse(text.text));
    if (!parsed.success) {
      await log(false, { ...usage, error: "schema_mismatch" });
      return { ok: false, reason: "invalid_output" };
    }
    await log(true, usage);
    return { ok: true, data: parsed.data };
  } catch (error) {
    await log(false, {
      error: error instanceof Error ? error.message : "unknown",
    });
    if (error instanceof Anthropic.RateLimitError)
      return { ok: false, reason: "rate_limited" };
    if (error instanceof Anthropic.APIError)
      console.warn(`[ai] ${opts.feature}: API error ${error.status}`);
    else console.warn(`[ai] ${opts.feature} failed`, error);
    return { ok: false, reason: "error" };
  }
}

/** Approximate USD cost of a call at claude-sonnet-5-5 list prices ($2 / $10 per million tokens). */
export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
): number {
  return (inputTokens * 2 + outputTokens * 10) / 1_000_000;
}
