/**
 * Pure part of reel auto-tagging: the rule-based fallback (format from shape/length,
 * discipline from the creator, niche/style/tools from title keywords) and the clean-up
 * applied to Claude's output. No I/O, so it can be unit-tested.
 */
import {
  discipline as disciplineOf,
  isDiscipline,
  type DisciplineSlug,
} from "../../disciplines.ts";

export const SHORT_MAX_S = 60;
const TAG_MAX = 40;

export type ReelTagSuggestion = {
  discipline: DisciplineSlug | null;
  niche: string | null;
  style: string | null;
  format: "short" | "long" | null;
  tools: string[];
  /** 0..1 */
  confidence: number;
};

export type ReelShape = {
  width: number | null;
  height: number | null;
  durationS: number | null;
};

/** Vertical or at most 60 s -> short; landscape/square and longer -> long; unknown -> null. */
export function formatFromShape({
  width,
  height,
  durationS,
}: ReelShape): "short" | "long" | null {
  const vertical = width && height ? height > width : null;
  if (vertical) return "short";
  if (durationS != null && durationS > 0 && durationS <= SHORT_MAX_S)
    return "short";
  if (vertical === false && durationS != null && durationS > SHORT_MAX_S)
    return "long";
  return null;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when the title mentions the term (case-insensitive, whole words, simple plurals/-ing). */
export function mentions(title: string, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return false;
  const stems = new Set([t]);
  if (t.length >= 3 && t.endsWith("s")) stems.add(t.slice(0, -1));
  if (t.length > 4 && t.endsWith("e")) stems.add(t.slice(0, -1));
  const alt = [...stems].map((s) => escape(s).replace(/ /g, "\\s+")).join("|");
  return new RegExp(
    `(^|[^a-z0-9])(${alt})(s|es|ing|ed|d)?($|[^a-z0-9])`,
    "i",
  ).test(title);
}

function firstMention(title: string, list: readonly string[]): string | null {
  return list.find((v) => mentions(title, v)) ?? null;
}

/** How many of a discipline's niches/styles/tools (and its label) the title mentions. */
function score(title: string, slug: DisciplineSlug): number {
  const d = disciplineOf(slug);
  if (!d) return 0;
  const words = [...d.niches, ...d.styles, ...d.tools];
  const labelWord = d.label.split(/[ /]/)[0];
  return (
    words.filter((w) => mentions(title, w)).length +
    (mentions(title, labelWord) ? 1 : 0)
  );
}

/** Rule-based tags: the creator's best-matching discipline (primary on ties), keyword niche/style/tools. */
export function ruleTagReel(
  input: { title: string; creatorDisciplines: string[] } & ReelShape,
): ReelTagSuggestion {
  const own = input.creatorDisciplines.filter(isDiscipline);
  const title = input.title.trim();
  let best: DisciplineSlug | null = own[0] ?? null;
  if (title && own.length > 1) {
    let bestScore = best ? score(title, best) : 0;
    for (const d of own.slice(1)) {
      const s = score(title, d);
      if (s > bestScore) {
        best = d;
        bestScore = s;
      }
    }
  }
  const d = disciplineOf(best);
  const niche = d && title ? firstMention(title, d.niches) : null;
  const style = d && title ? firstMention(title, d.styles) : null;
  const tools = d && title ? d.tools.filter((t) => mentions(title, t)) : [];
  const format = formatFromShape(input);
  const confidence = Math.min(
    0.6,
    0.2 + (niche ? 0.15 : 0) + (style ? 0.15 : 0) + (format ? 0.1 : 0),
  );
  return {
    discipline: best,
    niche,
    style,
    format,
    tools: [...tools],
    confidence,
  };
}

function tag(value: string | null): string | null {
  const v = value?.trim().replace(/\s+/g, " ") ?? "";
  if (!v) return null;
  return v.length > TAG_MAX ? v.slice(0, TAG_MAX).trim() : v;
}

/** Constrains Claude's output: discipline from the creator's own list, short tags, 0..1 confidence. */
export function sanitizeReelTags(
  raw: ReelTagSuggestion,
  creatorDisciplines: string[],
): ReelTagSuggestion {
  const own = creatorDisciplines.filter(isDiscipline);
  const allowed = own.length ? own : null;
  const discipline =
    raw.discipline &&
    isDiscipline(raw.discipline) &&
    (!allowed || allowed.includes(raw.discipline))
      ? raw.discipline
      : null;
  const seen = new Set<string>();
  const tools = raw.tools
    .map((t) => tag(t))
    .filter((t): t is string => {
      if (!t || seen.has(t.toLowerCase())) return false;
      seen.add(t.toLowerCase());
      return true;
    })
    .slice(0, 5);
  return {
    discipline,
    niche: tag(raw.niche),
    style: tag(raw.style),
    format: raw.format === "short" || raw.format === "long" ? raw.format : null,
    tools,
    confidence: Number.isFinite(raw.confidence)
      ? Math.max(0, Math.min(1, raw.confidence))
      : 0,
  };
}
