import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DISCIPLINES, DISCIPLINE_SLUGS } from "@/lib/disciplines";
import type { Database } from "@/lib/supabase/database.types";
import { claudeAvailable } from "../claude";
import { claudeJson } from "../claude-json";
import {
  MAX_SEARCH_LENGTH,
  mergeSearchFilters,
  ruleParseSearch,
  type SearchFilters,
} from "./smart-search-rules";

export type { SearchFilters } from "./smart-search-rules";

export type ParsedSearch = {
  filters: SearchFilters;
  /** "claude" when Claude's parse was merged over the rules, else "rules" */
  source: "claude" | "rules";
};

const FEATURE = "smart_search";

const OutputSchema = z.object({
  kind: z.enum(["creator", "agency"]).nullable(),
  discipline: z.enum(DISCIPLINE_SLUGS).nullable(),
  niche: z.string().max(60).nullable(),
  style: z.string().max(60).nullable(),
  language: z.string().max(40).nullable(),
  country: z.string().max(2).nullable(),
  budgetMaxCents: z.number().int().nullable(),
  format: z.enum(["short", "long"]).nullable(),
  semanticQuery: z.string().max(MAX_SEARCH_LENGTH),
});

const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: {
    kind: { anyOf: [{ type: "string", enum: ["creator", "agency"] }, { type: "null" }] },
    discipline: {
      anyOf: [{ type: "string", enum: [...DISCIPLINE_SLUGS] }, { type: "null" }],
    },
    niche: { type: ["string", "null"] },
    style: { type: ["string", "null"] },
    language: { type: ["string", "null"] },
    country: { type: ["string", "null"] },
    budgetMaxCents: { type: ["integer", "null"] },
    format: { anyOf: [{ type: "string", enum: ["short", "long"] }, { type: "null" }] },
    semanticQuery: { type: "string" },
  },
  required: [
    "kind",
    "discipline",
    "niche",
    "style",
    "language",
    "country",
    "budgetMaxCents",
    "format",
    "semanticQuery",
  ],
  additionalProperties: false,
} as const;

const SYSTEM = `You turn a search typed on Ritmo.ai's Explore page into filters. Ritmo.ai is a reel-first marketplace for hiring creators (video editors, motion designers, illustrators, 3D and Blender artists) and full-service agencies.
Return JSON only, using null for anything the search doesn't say:
- kind: "agency" if they want an agency or studio, "creator" if they explicitly want an individual/freelancer, else null.
- discipline: one of ${DISCIPLINES.map((d) => `"${d.slug}" (${d.label})`).join(", ")}, or null.
- niche: one of ${[...new Set(DISCIPLINES.flatMap((d) => d.niches))].join(", ")}; or null.
- style: one of ${[...new Set(DISCIPLINES.flatMap((d) => d.styles))].join(", ")}; or null.
- language: a language the talent should speak, as its English name (e.g. "Spanish"), or null.
- country: ISO 3166-1 alpha-2 code of where the talent should be based (e.g. "BR"), or null. A language alone is not a country.
- budgetMaxCents: the most they want to pay, in US cents ("under $200" = 20000), or null. Durations and counts are not budgets.
- format: "short" for short-form/vertical/reels/TikTok, "long" for long-form/YouTube videos, else null.
- semanticQuery: the descriptive part to match by meaning (subject, style, use case), without budget, country or language words and without filler like "find me". May be "".
Never invent values the search doesn't imply.`;

// Small in-memory cache: the same query is parsed once per server process for an hour.
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 300;
const cache = new Map<string, { at: number; value: SearchFilters }>();

function cacheGet(key: string): SearchFilters | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function cacheSet(key: string, value: SearchFilters) {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), value });
}

/**
 * Parses an Explore search into structured filters. Always runs the rule parser; when Claude
 * is configured and a signed-in user is given (for rate limiting and logging), Claude's parse
 * (feature "smart_search", effort "low") is merged over it. Never throws.
 */
export async function parseSearchQuery(
  text: string,
  ctx?: { supabase: SupabaseClient<Database>; userId: string } | null,
): Promise<ParsedSearch> {
  const input = text.slice(0, MAX_SEARCH_LENGTH).replace(/\s+/g, " ").trim();
  const rules = ruleParseSearch(input);
  if (!input || !ctx || !claudeAvailable())
    return { filters: rules, source: "rules" };

  const key = input.toLowerCase();
  const cached = cacheGet(key);
  if (cached) return { filters: cached, source: "claude" };

  const result = await claudeJson({
    supabase: ctx.supabase,
    userId: ctx.userId,
    feature: FEATURE,
    system: SYSTEM,
    prompt: `Search: ${JSON.stringify(input)}`,
    schema: OUTPUT_JSON_SCHEMA,
    validate: OutputSchema,
    effort: "low",
    maxTokens: 2000,
  });
  if (!result.ok) return { filters: rules, source: "rules" };

  const merged = mergeSearchFilters(rules, result.data);
  cacheSet(key, merged);
  return { filters: merged, source: "claude" };
}
