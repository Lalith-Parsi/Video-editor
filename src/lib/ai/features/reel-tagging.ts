import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  DISCIPLINE_SLUGS,
  disciplineLabel,
  isDiscipline,
  suggestionsFor,
} from "@/lib/disciplines";
import type { Database } from "@/lib/supabase/database.types";
import { claudeJson, type ClaudeImage } from "../claude-json";
import {
  formatFromShape,
  ruleTagReel,
  sanitizeReelTags,
  type ReelShape,
  type ReelTagSuggestion,
} from "./reel-tagging-rules";

export { ruleTagReel, type ReelTagSuggestion } from "./reel-tagging-rules";

/**
 * AI feature: suggest discipline/niche/style/format for a reel being uploaded, from its title
 * and three small frames grabbed in the browser (never stored). The creator confirms each
 * suggestion; falls back to rule-based tags when Claude is unavailable or declines.
 */
export const FEATURE = "reel_tagging";

const OutputSchema = z.object({
  discipline: z.enum(DISCIPLINE_SLUGS).nullable(),
  niche: z.string().nullable(),
  style: z.string().nullable(),
  format: z.enum(["short", "long"]).nullable(),
  tools: z.array(z.string()),
  confidence: z.number(),
});

function jsonSchema(disciplines: readonly string[]) {
  return {
    type: "object",
    properties: {
      discipline: {
        anyOf: [{ type: "string", enum: disciplines }, { type: "null" }],
      },
      niche: { anyOf: [{ type: "string" }, { type: "null" }] },
      style: { anyOf: [{ type: "string" }, { type: "null" }] },
      format: {
        anyOf: [{ type: "string", enum: ["short", "long"] }, { type: "null" }],
      },
      tools: { type: "array", items: { type: "string" } },
      confidence: { type: "number" },
    },
    required: ["discipline", "niche", "style", "format", "tools", "confidence"],
    additionalProperties: false,
  };
}

const SYSTEM = `You tag portfolio reels on Ritmo.ai, a marketplace for video editors, motion designers, illustrators, 3D and Blender artists.
You get the reel's title, its shape and length, and up to three frames from it. Suggest:
- discipline: which of the creator's disciplines the reel shows (only from the allowed slugs), or null if unclear.
- niche: one short niche (what it is for), preferably from the suggestion list, or null if unclear.
- style: one short style (how it is made), preferably from the suggestion list, or null if unclear.
- format: "short" for vertical or up to 60 seconds, "long" otherwise, or null if unknown.
- tools: software that is clearly identifiable (e.g. named in the title or visible in the frames); usually an empty array. Never guess.
- confidence: 0 to 1, how sure you are overall.
Tags are at most 3 words, Title Case. Describe only what you can see or read; never invent brands or clients.`;

export type ReelTagResult = {
  suggestion: ReelTagSuggestion;
  source: "claude" | "rules";
};

export async function suggestReelTags(opts: {
  supabase: SupabaseClient<Database>;
  userId: string;
  title: string;
  frames: ClaudeImage[];
  creatorDisciplines: string[];
  shape: ReelShape;
}): Promise<ReelTagResult> {
  const own = opts.creatorDisciplines.filter(isDiscipline);
  const fallback = (): ReelTagResult => ({
    suggestion: ruleTagReel({
      title: opts.title,
      creatorDisciplines: own,
      ...opts.shape,
    }),
    source: "rules",
  });
  // Nothing for Claude to look at: rules are as good.
  if (opts.frames.length === 0 && !opts.title.trim()) return fallback();

  const allowed = own.length ? own : [...DISCIPLINE_SLUGS];
  const { width, height, durationS } = opts.shape;
  const prompt = `Title: ${opts.title.trim() || "(none yet)"}
Shape: ${width && height ? `${width}x${height} (${height > width ? "vertical" : width > height ? "landscape" : "square"})` : "unknown"}
Length: ${durationS ? `${Math.round(durationS)} s` : "unknown"}
Allowed disciplines (slug: label): ${allowed.map((d) => `${d}: ${disciplineLabel(d)}`).join("; ")}
Suggested niches: ${suggestionsFor(allowed, "niches").join(", ")}
Suggested styles: ${suggestionsFor(allowed, "styles").join(", ")}
Known tools: ${suggestionsFor(allowed, "tools").join(", ")}
${opts.frames.length ? `The ${opts.frames.length} images above are frames from the reel, in order.` : "No frames available."}`;

  const result = await claudeJson({
    supabase: opts.supabase,
    userId: opts.userId,
    feature: FEATURE,
    system: SYSTEM,
    prompt,
    images: opts.frames,
    schema: jsonSchema(allowed),
    validate: OutputSchema,
    effort: "low",
    maxTokens: 4000,
  });
  if (!result.ok) return fallback();

  const suggestion = sanitizeReelTags(result.data, own);
  // The shape is a measured fact; prefer it over the model's guess when known.
  suggestion.format = formatFromShape(opts.shape) ?? suggestion.format;
  return { suggestion, source: "claude" };
}
