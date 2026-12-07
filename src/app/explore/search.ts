import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { embedText, toPgVector } from "@/lib/ai/embeddings";
import { parseSearchQuery } from "@/lib/ai/features/smart-search";
import {
  MAX_SEARCH_LENGTH,
  type SearchFilters,
} from "@/lib/ai/features/smart-search-rules";
import { includeDemo } from "@/lib/ai/match";
import type { TalentKind } from "@/lib/agencies";
import { discipline } from "@/lib/disciplines";
import { formatUsd } from "@/lib/format";
import { countryName } from "@/lib/geo";
import type { Database } from "@/lib/supabase/database.types";
import { isSearchKey, type ExploreSearch, type SearchKey } from "./url";

type Client = SupabaseClient<Database>;

/** A smart search in effect on /explore. */
export type ActiveSearch = {
  q: string;
  qx: SearchKey[];
  /** the parse with removed (`qx`) filters nulled out; text is "" when removed */
  filters: SearchFilters;
  parser: "claude" | "rules";
};

/** Reads `q` / `qx` and parses `q` (Claude when available and signed in, else rules). */
export async function readSearch(
  params: Record<string, string | string[] | undefined>,
  ctx: { supabase: Client; userId: string } | null,
): Promise<ActiveSearch | null> {
  const raw = typeof params.q === "string" ? params.q : null;
  const q = raw?.replace(/\s+/g, " ").trim().slice(0, MAX_SEARCH_LENGTH);
  if (!q) return null;
  const qx = [
    ...new Set(
      (typeof params.qx === "string" ? params.qx : "")
        .split(",")
        .map((s) => s.trim())
        .filter(isSearchKey),
    ),
  ];
  const parsed = await parseSearchQuery(q, ctx);
  const f = { ...parsed.filters };
  const off = new Set(qx);
  if (off.has("kind")) f.kind = null;
  if (off.has("discipline")) f.discipline = null;
  if (off.has("niche")) f.niche = null;
  if (off.has("style")) f.style = null;
  if (off.has("language")) f.language = null;
  if (off.has("country")) f.country = null;
  if (off.has("budget")) f.budgetMaxCents = null;
  if (off.has("format")) f.format = null;
  if (off.has("text")) f.semanticQuery = "";
  return { q, qx, filters: f, parser: parsed.source };
}

export const toExploreSearch = (
  s: ActiveSearch | null,
  extraQx: SearchKey[] = [],
): ExploreSearch | null =>
  s ? { q: s.q, qx: [...new Set([...s.qx, ...extraQx])] } : null;

/**
 * Similarity of each creator/agency to `text` (signed-in viewers only: the RPC needs
 * auth.uid()). Null when embedding or the RPC fails, so callers fall back to keywords.
 */
export async function semanticScores(
  supabase: Client,
  text: string,
  kind: TalentKind,
): Promise<Map<string, number> | null> {
  try {
    const vector = toPgVector(await embedText(text));
    const { data, error } = await supabase.rpc("match_creators_for_me", {
      p_limit: 200,
      p_include_demo: includeDemo(),
      p_query: vector,
      p_kind: kind,
    });
    if (error) {
      console.warn(
        "[ai] smart search: match_creators_for_me failed",
        error.message,
      );
      return null;
    }
    return new Map((data ?? []).map((r) => [r.user_id, r.similarity]));
  } catch (error) {
    console.warn("[ai] smart search: could not embed query", error);
    return null;
  }
}

/** Escapes LIKE wildcards so a label is matched literally (case-insensitively with ilike). */
export const likeLiteral = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export type SearchChip = { key: SearchKey; label: string };

/** Chips for the search filters that are actually applied (`applied`), in reading order. */
export function searchChips(
  f: SearchFilters,
  applied: ReadonlySet<SearchKey>,
): SearchChip[] {
  const chips: SearchChip[] = [];
  const add = (key: SearchKey, label: string | null) => {
    if (label && applied.has(key)) chips.push({ key, label });
  };
  add("kind", f.kind === "agency" ? "Agencies" : null);
  add("discipline", discipline(f.discipline)?.plural ?? null);
  add("niche", f.niche);
  add("style", f.style);
  add(
    "format",
    f.format === "short"
      ? "Short form"
      : f.format === "long"
        ? "Long form"
        : null,
  );
  add("language", f.language ? `Speaks ${f.language}` : null);
  add(
    "country",
    f.country ? `In ${countryName(f.country) ?? f.country}` : null,
  );
  add(
    "budget",
    f.budgetMaxCents != null ? `Up to ${formatUsd(f.budgetMaxCents)}` : null,
  );
  add("text", f.semanticQuery ? `Search for: “${f.semanticQuery}”` : null);
  return chips;
}

/** Which ranking ran, for the honest caption under the search box. */
export type SearchMode =
  | { kind: "smart" }
  | { kind: "keyword"; why: "signed_out" | "unavailable" | "no_text" };
