/**
 * Smart search, rule layer: turns a free-text Explore query into structured filters with
 * regexes and lookup tables only (no I/O), so it runs everywhere and is unit-tested.
 * The Claude layer (smart-search.ts) returns the same shape and is merged over this.
 *
 * Imported by node:test, so only relative `.ts` imports here.
 */
import {
  DISCIPLINES,
  isDiscipline,
  type DisciplineSlug,
} from "../../disciplines.ts";
import {
  COUNTRY_CODES,
  countryName,
  isCountryCode,
  type CountryCode,
} from "../../geo.ts";
import { inferDisciplines } from "../rank.ts";

export type SearchKind = "creator" | "agency";
export type SearchFormat = "short" | "long";

export type SearchFilters = {
  kind: SearchKind | null;
  discipline: DisciplineSlug | null;
  /** a known niche label, e.g. "Weddings" */
  niche: string | null;
  /** a known style label, e.g. "Cinematic" */
  style: string | null;
  /** language name in English, title case, e.g. "Spanish" */
  language: string | null;
  country: CountryCode | null;
  budgetMaxCents: number | null;
  format: SearchFormat | null;
  /** what's left to match by meaning / keywords, e.g. "cinematic wedding teaser" */
  semanticQuery: string;
};

export const EMPTY_SEARCH: SearchFilters = {
  kind: null,
  discipline: null,
  niche: null,
  style: null,
  language: null,
  country: null,
  budgetMaxCents: null,
  format: null,
  semanticQuery: "",
};

/** Longest input we parse; Explore truncates `q` to this. */
export const MAX_SEARCH_LENGTH = 200;

export const SEARCH_LANGUAGES = [
  "English",
  "Spanish",
  "Portuguese",
  "French",
  "German",
  "Italian",
  "Dutch",
  "Polish",
  "Russian",
  "Ukrainian",
  "Turkish",
  "Arabic",
  "Hebrew",
  "Persian",
  "Hindi",
  "Urdu",
  "Bengali",
  "Tamil",
  "Telugu",
  "Marathi",
  "Punjabi",
  "Gujarati",
  "Malayalam",
  "Kannada",
  "Mandarin",
  "Cantonese",
  "Chinese",
  "Japanese",
  "Korean",
  "Vietnamese",
  "Thai",
  "Indonesian",
  "Malay",
  "Filipino",
  "Tagalog",
  "Cebuano",
  "Swahili",
  "Yoruba",
  "Igbo",
  "Hausa",
  "Amharic",
  "Zulu",
  "Afrikaans",
  "Greek",
  "Swedish",
  "Norwegian",
  "Danish",
  "Finnish",
  "Czech",
  "Romanian",
  "Hungarian",
] as const;

/** Nationality words that aren't also language names ("Spanish", "French"… mean the language). */
const DEMONYMS: Record<string, CountryCode> = {
  american: "US",
  brazilian: "BR",
  nigerian: "NG",
  indian: "IN",
  mexican: "MX",
  british: "GB",
  canadian: "CA",
  kenyan: "KE",
  ghanaian: "GH",
  "south african": "ZA",
  argentine: "AR",
  argentinian: "AR",
  colombian: "CO",
  chilean: "CL",
  peruvian: "PE",
  australian: "AU",
  egyptian: "EG",
  pakistani: "PK",
  bangladeshi: "BD",
  "sri lankan": "LK",
  nepali: "NP",
  emirati: "AE",
  saudi: "SA",
  moroccan: "MA",
  ugandan: "UG",
  ethiopian: "ET",
  "new zealand": "NZ",
  irish: "IE",
  scottish: "GB",
  welsh: "GB",
};

const COUNTRY_ALIASES: Record<string, CountryCode> = {
  usa: "US",
  "u.s.": "US",
  "u.s.a.": "US",
  "united states": "US",
  america: "US",
  uk: "GB",
  "u.k.": "GB",
  britain: "GB",
  "great britain": "GB",
  england: "GB",
  scotland: "GB",
  wales: "GB",
  uae: "AE",
  dubai: "AE",
  "south korea": "KR",
  korea: "KR",
  russia: "RU",
  vietnam: "VN",
  "czech republic": "CZ",
  czechia: "CZ",
  turkey: "TR",
  türkiye: "TR",
  holland: "NL",
  "ivory coast": "CI",
};

/** Country names that are too often ordinary words or people's names to trust on their own. */
const AMBIGUOUS_COUNTRY_NAMES = new Set([
  "chad",
  "jordan",
  "georgia",
  "jersey",
  "reunion",
  "guernsey",
]);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

let countryTable: [string, CountryCode][] | null = null;
/** [lowercase name, code], longest names first so "South Africa" beats "Africa"-like prefixes. */
function countries(): [string, CountryCode][] {
  if (!countryTable) {
    const rows = new Map<string, CountryCode>();
    for (const code of COUNTRY_CODES) {
      const name = countryName(code);
      if (!name) continue;
      const key = fold(name);
      if (!AMBIGUOUS_COUNTRY_NAMES.has(key)) rows.set(key, code);
    }
    for (const [k, v] of Object.entries(COUNTRY_ALIASES)) rows.set(k, v);
    countryTable = [...rows].sort((a, b) => b[0].length - a[0].length);
  }
  return countryTable;
}

type Span = { start: number; end: number };

/** Working copy of the query: tracks the spans each rule consumed. */
class Query {
  readonly original: string;
  private text: string; // folded, same length as original
  readonly used: Span[] = [];

  constructor(original: string) {
    this.original = original;
    this.text = fold(original);
    // fold can change length for some characters; fall back to a plain lowercase copy
    if (this.text.length !== original.length)
      this.text = original.toLowerCase();
  }

  /**
   * First match of `re` that doesn't overlap an already-consumed span. Runs on the
   * lowercased, accent-folded text unless `caseSensitive` (then on the original).
   */
  find(re: RegExp, caseSensitive = false): RegExpExecArray | null {
    const g = new RegExp(
      re.source,
      re.flags.includes("g") ? re.flags : `${re.flags}g`,
    );
    const hay = caseSensitive ? this.original : this.text;
    let m: RegExpExecArray | null;
    while ((m = g.exec(hay))) {
      const start = m.index;
      const end = start + m[0].length;
      if (!this.used.some((u) => start < u.end && end > u.start)) return m;
      if (m[0].length === 0) g.lastIndex++;
    }
    return null;
  }

  consume(m: RegExpExecArray) {
    this.used.push({ start: m.index, end: m.index + m[0].length });
  }

  /** The text minus consumed spans (original casing). */
  remainder(extra: Span[] = []): string {
    const spans = [...this.used, ...extra].sort((a, b) => a.start - b.start);
    let out = "";
    let at = 0;
    for (const s of spans) {
      if (s.start > at) out += this.original.slice(at, s.start);
      out += " ";
      at = Math.max(at, s.end);
    }
    out += this.original.slice(at);
    return out;
  }
}

const NUM = String.raw`\$?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(k|thousand)?\s*(?:usd|us\s?dollars|dollars|bucks|\$)?(?![\d.,]|\s*(?:%|x\b|p\b|fps|s\b|secs?\b|seconds?|mins?\b|minutes?|h\b|hrs?\b|hours?|days?|weeks?|months?|years?|revisions?|reels?|videos?|clips?|episodes?|people|k?\s*(?:followers|subs|subscribers|views)))`;
const BUDGET_PATTERNS = [
  new RegExp(
    String.raw`(?:\b(?:for\s+)?(?:under|below|less\s+than|max(?:imum)?|up\s*to|upto|within|cheaper\s+than|no\s+more\s+than|at\s+most|budget(?:\s+of)?(?:\s+is)?|on\s+a\s+budget\s+of)\s*:?\s*|<=?\s*)${NUM}`,
    "i",
  ),
  new RegExp(String.raw`${NUM}\s*(?:budget|max|or\s+less|and\s+under)\b`, "i"),
  // a bare dollar amount ("a wedding edit for $300") is read as the most they want to spend
  new RegExp(
    String.raw`(?:\bfor\s+|\bat\s+|\baround\s+|\babout\s+|~\s*)?(?=\$)${NUM}`,
    "i",
  ),
];

function toCents(amount: string, thousand: string | undefined): number | null {
  const n = Number(amount.replace(/,/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const usd = thousand ? n * 1000 : n;
  if (usd > 10_000_000) return null;
  return Math.round(usd * 100);
}

const KIND_AGENCY =
  /\b(?:full[-\s]service\s+)?(?:agenc(?:y|ies)|studios?|production\s+(?:house|company)|full[-\s]service)\b/i;
const KIND_CREATOR =
  /\b(?:freelancers?|individual|solo\s+creator|creators?)\b/i;

const FORMAT_SHORT =
  /\b(?:short[-\s]?form|shorts|short(?![-\s]+(?:notice|deadline|turnaround|time))|reels?|tiktoks?|vertical(?:\s+videos?)?|9:16)\b/i;
const FORMAT_LONG =
  /\b(?:long[-\s]?form|youtube\s+videos?|full[-\s]length|horizontal(?:\s+videos?)?|16:9)\b/i;

/** Known niche/style labels with a singular/plural-tolerant matcher, longest first. */
function tagTable(
  kind: "niches" | "styles",
): { label: string; re: RegExp; disciplines: string[] }[] {
  const byLabel = new Map<string, string[]>();
  for (const d of DISCIPLINES)
    for (const t of d[kind])
      byLabel.set(t, [...(byLabel.get(t) ?? []), d.slug]);
  return [...byLabel]
    .map(([label, disciplines]) => {
      const words = fold(label).replace(/s$/, "");
      return {
        label,
        disciplines,
        re: new RegExp(
          String.raw`\b${escape(words).replace(/\\?\s+/g, "[-\\s]+")}(?:s|es)?\b`,
          "i",
        ),
      };
    })
    .sort((a, b) => b.label.length - a.label.length);
}
const NICHES = tagTable("niches");
const STYLES = tagTable("styles");

function pickTag(
  q: Query,
  table: typeof NICHES,
  discipline: string | null,
  skip: Span[],
): string | null {
  const hits = table.flatMap((t) => {
    const m = q.find(t.re);
    if (!m) return [];
    const start = m.index;
    const end = start + m[0].length;
    if (skip.some((s) => start < s.end && end > s.start)) return [];
    return [{ t, m }];
  });
  if (!hits.length) return null;
  // Prefer a tag that belongs to the inferred discipline.
  const best =
    (discipline && hits.find((h) => h.t.disciplines.includes(discipline))) ||
    hits[0];
  return best.t.label;
}

const FILLER =
  /\b(?:i\s+need|i\s+want|we\s+need|we\s+want|looking\s+for|find\s+me|show\s+me|find|search(?:ing)?\s+for|someone|somebody|who\s+(?:can|does|speaks?)|that\s+(?:can|does|speaks?)|speaks?|speaking|speaker|fluent\s+in|based|from|in|located|for|with|a|an|the|me|please|some|any)\b/gi;

function cleanSemantic(text: string): string {
  const stripped = text
    .replace(FILLER, " ")
    .replace(/[,;:!?()"“”]+/g, " ")
    .replace(/(^|\s)[-–—/&+]+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /[a-z0-9]/i.test(stripped) ? stripped : "";
}

/**
 * Rule-based parse of an Explore search. Every field is null (or "") when not recognised.
 * - budget: "under $200", "below 200 usd", "< $1k", "max 1,500"
 * - language: "Spanish", "Hindi-speaking", "speaks Portuguese"
 * - country: names ("Brazil", "UK"), "from/in/based in X", demonyms ("Nigerian")
 * - kind: "agency" / "studio" → agency; "freelancer" → creator
 * - format: "short/reels/tiktok" → short, "long-form/youtube video" → long
 * - discipline: via inferDisciplines (format words don't count)
 */
export function ruleParseSearch(input: string): SearchFilters {
  const original = input
    .slice(0, MAX_SEARCH_LENGTH)
    .replace(/\s+/g, " ")
    .trim();
  if (!original) return { ...EMPTY_SEARCH };
  const q = new Query(original);
  const out: SearchFilters = { ...EMPTY_SEARCH };

  for (const re of BUDGET_PATTERNS) {
    const m = q.find(re);
    if (m) {
      const cents = toCents(m[1], m[2]);
      if (cents != null) {
        out.budgetMaxCents = cents;
        q.consume(m);
        break;
      }
    }
  }

  for (const lang of SEARCH_LANGUAGES) {
    const m = q.find(
      new RegExp(
        String.raw`\b(?:(?:speaks?|speaking|fluent\s+in|in)\s+)?${lang.toLowerCase()}(?:[-\s]+(?:speaking|speaker|speakers|language))?\b`,
        "i",
      ),
    );
    if (m) {
      out.language = lang === "Tagalog" ? "Filipino" : lang;
      q.consume(m);
      break;
    }
  }

  const PLACE_PREFIX = String.raw`(?:\b(?:based\s+in|located\s+in|from|in)\s+)?`;
  for (const [name, code] of countries()) {
    // Short abbreviations only count in capitals ("help us" isn't the US).
    const abbreviation = /^(?:usa|uk|uae)$/.test(name);
    const m = abbreviation
      ? q.find(
          new RegExp(String.raw`${PLACE_PREFIX}\b${name.toUpperCase()}\b`),
          true,
        )
      : q.find(
          new RegExp(
            String.raw`${PLACE_PREFIX}(?<![\w.])${escape(name)}(?![\w])`,
            "i",
          ),
        );
    if (!m) continue;
    out.country = code;
    q.consume(m);
    break;
  }
  if (!out.country) {
    const us = q.find(new RegExp(String.raw`${PLACE_PREFIX}\bUS\b`), true);
    if (us) {
      out.country = "US";
      q.consume(us);
    }
  }
  if (!out.country) {
    for (const [word, code] of Object.entries(DEMONYMS).sort(
      (a, b) => b[0].length - a[0].length,
    )) {
      const m = q.find(new RegExp(String.raw`\b${escape(word)}\b`, "i"));
      if (m) {
        out.country = code;
        q.consume(m);
        break;
      }
    }
  }

  const agency = q.find(KIND_AGENCY);
  if (agency) {
    out.kind = "agency";
    q.consume(agency);
  } else {
    const creator = q.find(KIND_CREATOR);
    if (creator) {
      out.kind = "creator";
      q.consume(creator);
    }
  }

  // Format words are kept in the semantic text but don't imply a discipline or niche.
  const formatSpans: Span[] = [];
  const long = q.find(FORMAT_LONG);
  const short = q.find(FORMAT_SHORT);
  for (const m of [long, short])
    if (m) formatSpans.push({ start: m.index, end: m.index + m[0].length });
  // Both ("turn long videos into shorts") is ambiguous: leave the format open.
  if (long && !short) out.format = "long";
  else if (short && !long) out.format = "short";

  const forDiscipline = q.remainder(formatSpans);
  const inferred = inferDisciplines(forDiscipline)[0] ?? null;
  out.discipline = isDiscipline(inferred) ? inferred : null;

  out.niche = pickTag(q, NICHES, out.discipline, formatSpans);
  out.style = pickTag(q, STYLES, out.discipline, formatSpans);

  out.semanticQuery = cleanSemantic(q.remainder());
  return out;
}

const LANGUAGE_BY_LOWER = new Map(
  SEARCH_LANGUAGES.map((l) => [l.toLowerCase(), l]),
);

/** Canonical language name, or null for anything unknown. */
export function normalizeLanguage(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  if (!v) return null;
  if (v === "tagalog") return "Filipino";
  return (
    LANGUAGE_BY_LOWER.get(v) ??
    value.trim().replace(/^\p{L}/u, (c) => c.toUpperCase())
  );
}

const ALL_NICHES = new Map(NICHES.map((t) => [t.label.toLowerCase(), t.label]));
const ALL_STYLES = new Map(STYLES.map((t) => [t.label.toLowerCase(), t.label]));

/**
 * Claude's parse merged over the rule parse: each Claude value wins when it's valid
 * (known discipline slug, ISO country, known niche/style, positive budget), otherwise the
 * rule value stays.
 */
export function mergeSearchFilters(
  rules: SearchFilters,
  ai: Partial<Record<keyof SearchFilters, unknown>>,
): SearchFilters {
  const str = (v: unknown) =>
    typeof v === "string" && v.trim() ? v.trim() : null;
  const kind = str(ai.kind);
  const discipline = str(ai.discipline);
  const country = str(ai.country)?.toUpperCase() ?? null;
  const format = str(ai.format);
  const niche = str(ai.niche)?.toLowerCase();
  const style = str(ai.style)?.toLowerCase();
  const budget =
    typeof ai.budgetMaxCents === "number"
      ? Math.round(ai.budgetMaxCents)
      : null;
  const semantic = str(ai.semanticQuery);
  return {
    kind: kind === "creator" || kind === "agency" ? kind : rules.kind,
    discipline: isDiscipline(discipline) ? discipline : rules.discipline,
    niche: (niche && ALL_NICHES.get(niche)) || rules.niche,
    style: (style && ALL_STYLES.get(style)) || rules.style,
    language: normalizeLanguage(str(ai.language)) ?? rules.language,
    country: isCountryCode(country) ? country : rules.country,
    budgetMaxCents:
      budget != null && budget > 0 && budget <= 1_000_000_000
        ? budget
        : rules.budgetMaxCents,
    format: format === "short" || format === "long" ? format : rules.format,
    semanticQuery: semantic
      ? semantic.slice(0, MAX_SEARCH_LENGTH)
      : rules.semanticQuery,
  };
}

/** Words worth matching by keyword (signed-out search): 3+ letters, no filler. */
export function searchKeywords(semanticQuery: string): string[] {
  const STOP = new Set([
    "and",
    "the",
    "for",
    "with",
    "who",
    "can",
    "does",
    "that",
    "this",
    "very",
    "good",
    "great",
    "best",
    "really",
    "need",
    "want",
    "make",
    "making",
    "made",
    "video",
    "videos",
    "artist",
    "artists",
    "editor",
    "editors",
    "designer",
    "designers",
  ]);
  return [
    ...new Set(
      fold(semanticQuery)
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 3 && !STOP.has(w)),
    ),
  ].slice(0, 8);
}

/** How many of `keywords` appear in `text` (case/accents ignored, prefix match on words). */
export function keywordScore(keywords: string[], text: string): number {
  if (!keywords.length) return 0;
  const hay = ` ${fold(text).replace(/[^a-z0-9]+/g, " ")} `;
  let score = 0;
  for (const k of keywords) {
    const stem = k.length > 4 ? k.replace(/(?:es|s|ing|ed)$/, "") : k;
    if (hay.includes(` ${stem}`)) score++;
  }
  return score;
}
