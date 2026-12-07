import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { countryName } from "@/lib/geo";
import type { Database } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";
import { claudeAvailable } from "../claude";
import { claudeJson } from "../claude-json";
import {
  formatDollars,
  toGuidance,
  whoLabel,
  type PriceAudience,
  type PriceGuidance,
  type PriceKind,
  type PriceStatsRow,
} from "./price-guidance-format";

export {
  MIN_SAMPLE,
  type PriceAudience,
  type PriceGuidance,
  type PriceKind,
} from "./price-guidance-format";

type Client = SupabaseClient<Database>;
const FEATURE = "price_guidance";

const OutputSchema = z.object({ explanation: z.string().min(1).max(240) });
const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: { explanation: { type: "string" } },
  required: ["explanation"],
  additionalProperties: false,
} as const;

const SYSTEM = `You write a one-sentence price hint on Ritmo.ai, a marketplace for hiring video editors, motion designers, illustrators, 3D and Blender artists, and full-service agencies.
Use only the numbers you are given, written exactly as given (already formatted in USD). Never add other numbers, percentages or claims. One plain sentence of at most 28 words, no emoji, no exclamation marks. Speak to the reader described.`;

// The explanation only depends on the numbers, so cache it per process for a day.
const cache = new Map<string, { at: number; text: string }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

async function stats(
  supabase: Client,
  discipline: string | null,
  country: string | null,
  kind: PriceKind,
): Promise<PriceStatsRow | null> {
  const { data, error } = await supabase.rpc("price_stats", {
    p_discipline: discipline ?? undefined,
    p_country: country ?? undefined,
    p_kind: kind,
  });
  if (error) {
    console.warn("[ai] price_stats failed", error.message);
    return null;
  }
  // "rates" = what talent asks (creator rate_min_cents, agency budget_min_cents).
  const row = data?.find((r) => r.source === "rates");
  if (!row) return null;
  return {
    sampleSize: row.sample_size ?? 0,
    p25: row.p25_cents ?? null,
    p50: row.p50_cents ?? null,
    p75: row.p75_cents ?? null,
  };
}

/**
 * Price percentiles for a discipline (country first, global if the country has fewer than
 * 5 prices) plus a one-sentence explanation: Claude (feature "price_guidance", effort "low")
 * when available and the viewer is signed in, otherwise a template. Never throws.
 */
export async function getPriceGuidance(opts: {
  discipline: string | null;
  country?: string | null;
  kind: PriceKind;
  /** who reads the hint; defaults to the kind (creator/agency) */
  audience?: PriceAudience;
}): Promise<PriceGuidance> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return priceGuidanceWith(supabase, { ...opts, userId: user?.id ?? null });
}

/** getPriceGuidance with an explicit client and user (for callers that already have them). */
export async function priceGuidanceWith(
  supabase: Client,
  opts: {
    discipline: string | null;
    country?: string | null;
    kind: PriceKind;
    audience?: PriceAudience;
    userId: string | null;
  },
): Promise<PriceGuidance> {
  const country = opts.country ?? null;
  const audience = opts.audience ?? opts.kind;
  const [countryRow, globalRow] = await Promise.all([
    country ? stats(supabase, opts.discipline, country, opts.kind) : null,
    stats(supabase, opts.discipline, null, opts.kind),
  ]);
  const guidance = toGuidance({
    audience,
    kind: opts.kind,
    discipline: opts.discipline,
    country,
    countryRow,
    globalRow,
  });
  if (
    !guidance.enoughData ||
    !opts.userId ||
    !claudeAvailable() ||
    guidance.p25 == null ||
    guidance.p50 == null ||
    guidance.p75 == null
  )
    return guidance;

  const facts = {
    reader:
      audience === "hirer"
        ? "a client about to hire and set a budget"
        : audience === "agency"
          ? "an agency setting its typical project minimum"
          : "a creator setting their starting rate",
    talent: whoLabel(opts.discipline, opts.kind),
    where:
      guidance.scope === "country"
        ? (countryName(guidance.country) ?? "their country")
        : "worldwide",
    what: opts.kind === "agency" ? "typical project minimum" : "starting rate",
    p25: formatDollars(guidance.p25),
    median: formatDollars(guidance.p50),
    p75: formatDollars(guidance.p75),
    sampleSize: guidance.sampleSize,
  };
  const key = JSON.stringify(facts);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS)
    return { ...guidance, explanation: hit.text };

  const result = await claudeJson({
    supabase,
    userId: opts.userId,
    feature: FEATURE,
    system: SYSTEM,
    prompt: `Write the hint for ${facts.reader}. On Ritmo.ai, ${facts.talent} (${facts.where}, ${facts.sampleSize} profiles) have a ${facts.what} whose 25th percentile is ${facts.p25}, median ${facts.median}, 75th percentile ${facts.p75}.`,
    schema: OUTPUT_JSON_SCHEMA,
    validate: OutputSchema,
    effort: "low",
    maxTokens: 1500,
  });
  if (!result.ok || !numbersAreGiven(result.data.explanation, facts))
    return guidance;
  const text = result.data.explanation.trim();
  cache.set(key, { at: Date.now(), text });
  return { ...guidance, explanation: text };
}

/** Rejects a sentence that mentions any dollar amount other than the ones we gave. */
function numbersAreGiven(
  text: string,
  facts: { p25: string; median: string; p75: string },
): boolean {
  const allowed = new Set([facts.p25, facts.median, facts.p75]);
  const amounts = text.match(/\$[\d,.]+k?/g) ?? [];
  return amounts.every((a) => allowed.has(a.replace(/[.,]$/, "")));
}
