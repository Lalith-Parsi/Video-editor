/**
 * Price guidance, pure part: picks the country or global sample and writes the template
 * sentence. Numbers always come from SQL (price_stats); nothing here invents them.
 *
 * Imported by node:test, so only relative `.ts` imports here.
 */
import { discipline } from "../../disciplines.ts";
import { countryName } from "../../geo.ts";

/** Below this many prices we say "Not enough data yet" instead of showing a range. */
export const MIN_SAMPLE = 5;

export type PriceAudience = "creator" | "agency" | "hirer";
export type PriceKind = "creator" | "agency";

export type PriceStatsRow = {
  sampleSize: number;
  p25: number | null;
  p50: number | null;
  p75: number | null;
};

export type PriceGuidance = {
  enoughData: boolean;
  sampleSize: number;
  /** cents; null when there's not enough data */
  p25: number | null;
  p50: number | null;
  p75: number | null;
  scope: "country" | "global";
  /** ISO code when scope is "country" */
  country: string | null;
  explanation: string;
};

/** Use the country sample when it has at least MIN_SAMPLE prices, else the global one. */
export function chooseScope(
  countryRow: PriceStatsRow | null,
  globalRow: PriceStatsRow | null,
): { scope: "country" | "global"; row: PriceStatsRow | null } {
  if (countryRow && countryRow.sampleSize >= MIN_SAMPLE)
    return { scope: "country", row: countryRow };
  return { scope: "global", row: globalRow };
}

/** "$450", "$1,200", "$12.5k" style whole-dollar amounts. */
export function formatDollars(cents: number): string {
  const usd = Math.round(cents / 100);
  if (usd >= 10_000) {
    const k = Math.round(usd / 100) / 10;
    return `$${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return `$${usd.toLocaleString("en-US")}`;
}

/** "3D artists", "video editors", "agencies", "creators". */
export function whoLabel(
  disciplineSlug: string | null,
  kind: PriceKind,
): string {
  if (kind === "agency") {
    const d = discipline(disciplineSlug);
    return d ? `agencies offering ${d.plural.toLowerCase()}` : "agencies";
  }
  const d = discipline(disciplineSlug);
  if (!d) return "creators";
  // "3D artists" keeps its capitals; the rest read naturally in lowercase.
  return /^\d/.test(d.plural) ? d.plural : d.plural.toLowerCase();
}

/**
 * The fallback sentence, e.g. "Most 3D artists on Ritmo.ai set starting rates between $200 and $450;
 * the middle is $400."
 */
export function templateExplanation(opts: {
  audience: PriceAudience;
  kind: PriceKind;
  discipline: string | null;
  scope: "country" | "global";
  country: string | null;
  row: PriceStatsRow | null;
}): string {
  const { row } = opts;
  if (
    !row ||
    row.sampleSize < MIN_SAMPLE ||
    row.p25 == null ||
    row.p50 == null ||
    row.p75 == null
  )
    return "Not enough data yet to suggest a price.";
  const who = whoLabel(opts.discipline, opts.kind);
  const where =
    opts.scope === "country" && countryName(opts.country)
      ? ` in ${countryName(opts.country)}`
      : "";
  const low = formatDollars(row.p25);
  const high = formatDollars(row.p75);
  const mid = formatDollars(row.p50);
  const range = low === high ? `around ${low}` : `between ${low} and ${high}`;
  if (opts.kind === "agency")
    return `Most ${who}${where} on Ritmo.ai have typical projects starting ${range}; the middle is ${mid}.`;
  if (opts.audience === "hirer")
    return `Most ${who}${where} on Ritmo.ai have starting rates ${range}; the middle is ${mid}.`;
  return `Most ${who}${where} on Ritmo.ai set starting rates ${range}; the middle is ${mid}.`;
}

export function toGuidance(opts: {
  audience: PriceAudience;
  kind: PriceKind;
  discipline: string | null;
  country: string | null;
  countryRow: PriceStatsRow | null;
  globalRow: PriceStatsRow | null;
}): PriceGuidance {
  const { scope, row } = chooseScope(opts.countryRow, opts.globalRow);
  const enoughData =
    !!row &&
    row.sampleSize >= MIN_SAMPLE &&
    row.p25 != null &&
    row.p50 != null &&
    row.p75 != null;
  return {
    enoughData,
    sampleSize: row?.sampleSize ?? 0,
    p25: enoughData ? row!.p25 : null,
    p50: enoughData ? row!.p50 : null,
    p75: enoughData ? row!.p75 : null,
    scope,
    country: scope === "country" ? opts.country : null,
    explanation: templateExplanation({
      ...opts,
      scope,
      country: opts.country,
      row,
    }),
  };
}
