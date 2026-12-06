import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  CLAUDE_MODEL,
  SERVER_SIDE_FALLBACK_BETA,
  claude,
  claudeAvailable,
} from "../claude";
import { logAiCall, withinRateLimit } from "../usage";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * AI feature: one short "why this match" line per suggestion.
 * Pattern for future AI features: a typed input, a JSON-schema output validated with zod,
 * a 24 h per-user cache, and a rule-based fallback when Claude is unavailable or declines.
 */
export const FEATURE = "match_explanations_v1";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export type ExplainItem = {
  id: string;
  /** compact facts about the candidate, e.g. "3D artist · Product renders, Blender · $120 · Lisbon" */
  summary: string;
  /** rule-based reason, used if Claude isn't available */
  fallback: string;
};

export type Explanations = {
  reasons: Record<string, string>;
  source: "claude" | "rules" | "cache";
};

const OutputSchema = z.object({
  items: z.array(z.object({ id: z.string(), reason: z.string().max(200) })),
});

const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        properties: { id: { type: "string" }, reason: { type: "string" } },
        required: ["id", "reason"],
        additionalProperties: false,
      },
    },
  },
  required: ["items"],
  additionalProperties: false,
} as const;

const SYSTEM = `You write the one-line "why this match" notes on Ritmo.ai, a marketplace where people hire video editors, motion designers, illustrators, 3D and Blender artists, and full-service agencies.
For each candidate, write one plain sentence of at most 18 words telling the viewer why it fits what they described. Use only facts given in the candidate summary and the viewer's request; never invent ratings, clients or numbers. No emoji, no exclamation marks, no "This creator". Return every candidate id exactly once.`;

function rules(items: ExplainItem[]): Explanations {
  return {
    reasons: Object.fromEntries(items.map((i) => [i.id, i.fallback])),
    source: "rules",
  };
}

export async function explainMatches(
  supabase: SupabaseClient<Database>,
  userId: string,
  viewerRequest: string,
  items: ExplainItem[],
): Promise<Explanations> {
  if (items.length === 0) return { reasons: {}, source: "rules" };
  if (!claudeAvailable()) return rules(items);

  const cacheKey = createHash("sha256")
    .update(
      JSON.stringify([viewerRequest, items.map((i) => [i.id, i.summary])]),
    )
    .digest("hex")
    .slice(0, 40);

  const { data: cached } = await supabase
    .from("ai_match_cache")
    .select("payload, created_at")
    .eq("user_id", userId)
    .eq("feature", FEATURE)
    .eq("cache_key", cacheKey)
    .maybeSingle();
  if (
    cached &&
    Date.now() - new Date(cached.created_at).getTime() < CACHE_TTL_MS
  ) {
    const parsed = OutputSchema.safeParse(cached.payload);
    if (parsed.success) return merge(items, parsed.data, "cache");
  }

  if (!(await withinRateLimit(supabase, userId))) return rules(items);

  const started = Date.now();
  const log = (
    ok: boolean,
    extra: { input?: number; output?: number; error?: string } = {},
  ) =>
    logAiCall(supabase, {
      userId,
      feature: FEATURE,
      model: CLAUDE_MODEL,
      inputTokens: extra.input,
      outputTokens: extra.output,
      durationMs: Date.now() - started,
      ok,
      error: extra.error,
    });

  try {
    const response = await claude().beta.messages.create({
      model: CLAUDE_MODEL,
      max_tokens: 4000,
      betas: [SERVER_SIDE_FALLBACK_BETA],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: OUTPUT_JSON_SCHEMA },
      },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: `Viewer is looking for:\n${viewerRequest}\n\nCandidates:\n${items
            .map((i) => `- id: ${i.id}\n  ${i.summary}`)
            .join("\n")}`,
        },
      ],
    });

    const usage = {
      input: response.usage.input_tokens,
      output: response.usage.output_tokens,
    };
    if (
      response.stop_reason === "refusal" ||
      response.stop_reason === "max_tokens"
    ) {
      console.warn(`[ai] match explanations stopped: ${response.stop_reason}`);
      await log(false, { ...usage, error: response.stop_reason });
      return rules(items);
    }
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") {
      await log(false, { ...usage, error: "no_text" });
      return rules(items);
    }
    const parsed = OutputSchema.safeParse(JSON.parse(text.text));
    if (!parsed.success) {
      await log(false, { ...usage, error: "schema_mismatch" });
      return rules(items);
    }
    await log(true, usage);

    await supabase.from("ai_match_cache").upsert({
      user_id: userId,
      feature: FEATURE,
      cache_key: cacheKey,
      payload: parsed.data,
      created_at: new Date().toISOString(),
    });
    return merge(items, parsed.data, "claude");
  } catch (error) {
    await log(false, {
      error: error instanceof Error ? error.message : "unknown",
    });
    if (error instanceof Anthropic.AuthenticationError) {
      console.warn(
        "[ai] Claude credentials rejected; using rule-based reasons",
      );
    } else if (error instanceof Anthropic.RateLimitError) {
      console.warn("[ai] Claude rate limited; using rule-based reasons");
    } else if (error instanceof Anthropic.APIError) {
      console.warn(
        `[ai] Claude API error ${error.status}; using rule-based reasons`,
      );
    } else {
      console.warn(
        "[ai] match explanations failed; using rule-based reasons",
        error,
      );
    }
    return rules(items);
  }
}

function merge(
  items: ExplainItem[],
  output: z.infer<typeof OutputSchema>,
  source: "claude" | "cache",
): Explanations {
  const byId = new Map(output.items.map((i) => [i.id, i.reason.trim()]));
  return {
    reasons: Object.fromEntries(
      items.map((i) => [i.id, byId.get(i.id) || i.fallback]),
    ),
    source,
  };
}
