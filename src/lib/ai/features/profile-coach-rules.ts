/**
 * Pure part of the profile coach: the rule-based fallback and the clean-up applied to
 * Claude's output (length limits, tags only from the profile, its reels and the discipline
 * suggestion lists). No I/O, so it can be unit-tested.
 */
import { suggestionsFor } from "../../disciplines.ts";

export const HEADLINE_MAX = 120;
export const BIO_MAX = 600;
export const TAG_MAX = 40;
/** Same cap as the editor profile form (tagList max 10). */
export const TAGS_PER_FIELD = 10;
const SUGGESTIONS_PER_FIELD = 5;

export type TagField = "niches" | "styles" | "tools";

export type CoachReel = {
  title: string;
  niche: string | null;
  style: string | null;
  discipline: string | null;
};

export type CoachInput = {
  kind: "creator" | "agency";
  headline: string | null;
  bio: string | null;
  niches: string[];
  styles: string[];
  tools: string[];
  languages: string[];
  services: string[];
  primaryDiscipline: string | null;
  secondaryDisciplines: string[];
  reels: CoachReel[];
};

/** Suggestions per field. Tag lists hold tags to ADD (never ones already on the profile). */
export type CoachSuggestions = {
  headline: string | null;
  bio: string | null;
  niches: string[];
  styles: string[];
  tools: string[];
  tips: string[];
};

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

function clean(tag: string): string {
  return tag.trim().replace(/\s+/g, " ");
}

/** Disciplines to draw suggestion lists from: primary, secondaries, then any the reels show. */
export function coachDisciplines(input: CoachInput): string[] {
  const out: string[] = [];
  for (const d of [
    input.primaryDiscipline,
    ...input.secondaryDisciplines,
    ...input.reels.map((r) => r.discipline),
  ]) {
    if (d && !out.includes(d)) out.push(d);
  }
  return out;
}

/** Reel niches or styles, most frequent first (ties keep first-seen order). */
function reelTags(reels: CoachReel[], field: "niche" | "style"): string[] {
  const counts = new Map<string, { tag: string; n: number; first: number }>();
  reels.forEach((r, i) => {
    const raw = r[field];
    if (!raw || !clean(raw) || clean(raw).length > TAG_MAX) return;
    const k = key(raw);
    const hit = counts.get(k);
    if (hit) hit.n += 1;
    else counts.set(k, { tag: clean(raw), n: 1, first: i });
  });
  return [...counts.values()]
    .sort((a, b) => b.n - a.n || a.first - b.first)
    .map((c) => c.tag);
}

/** Every tag the coach may suggest for a field: what the reels show plus the discipline lists. */
export function allowedTags(input: CoachInput, field: TagField): string[] {
  const fromReels =
    field === "niches"
      ? reelTags(input.reels, "niche")
      : field === "styles"
        ? reelTags(input.reels, "style")
        : [];
  return dedupe([
    ...fromReels,
    ...suggestionsFor(coachDisciplines(input), field),
  ]);
}

function dedupe(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    const c = clean(t);
    if (!c || seen.has(key(c))) continue;
    seen.add(key(c));
    out.push(c);
  }
  return out;
}

/** Keeps candidates that are allowed, not already on the profile, within the field's room. */
function pickTags(
  input: CoachInput,
  field: TagField,
  candidates: string[],
): string[] {
  const allowed = new Map(allowedTags(input, field).map((t) => [key(t), t]));
  const current = new Set(input[field].map(key));
  const limit = Math.min(
    SUGGESTIONS_PER_FIELD,
    Math.max(0, TAGS_PER_FIELD - input[field].length),
  );
  const out: string[] = [];
  for (const c of dedupe(candidates)) {
    if (out.length >= limit) break;
    const canonical = allowed.get(key(c));
    if (!canonical || current.has(key(c))) continue;
    out.push(canonical);
  }
  return out;
}

/** Practical, fact-free tips about what is missing from the profile. */
export function ruleTips(input: CoachInput): string[] {
  const tips: string[] = [];
  const agency = input.kind === "agency";
  if (!input.headline?.trim())
    tips.push(
      agency
        ? "Add a one-line headline that says what your agency delivers."
        : "Add a one-line headline that says what you make and for whom.",
    );
  const bio = input.bio?.trim() ?? "";
  if (!bio)
    tips.push(
      agency
        ? "Add a bio: what your team does, how you work and who you work with."
        : "Add a bio: what you make, how you work and who you like working with.",
    );
  else if (bio.length < 120)
    tips.push("Expand your bio to two or three sentences.");
  if (input.reels.length < 3)
    tips.push(
      input.reels.length === 0
        ? "Upload at least 3 reels. Hirers decide from your work first."
        : `Upload at least 3 reels (you have ${input.reels.length}).`,
    );
  if (input.reels.some((r) => !r.niche || !r.style))
    tips.push(
      "Tag each reel with a niche and a style so it shows up in search.",
    );
  if (input.niches.length === 0)
    tips.push("Add at least one niche so hirers can find you.");
  if (input.styles.length === 0) tips.push("Add the styles you work in.");
  if (input.tools.length === 0) tips.push("List the tools you use.");
  if (input.languages.length === 0)
    tips.push("Add the languages you can work in.");
  if (agency && input.services.length === 0)
    tips.push("List the services your agency offers.");
  return tips;
}

/** Rule-based coach: tag suggestions from reels + discipline lists, and tips. No headline/bio. */
export function ruleCoach(input: CoachInput): CoachSuggestions {
  return {
    headline: null,
    bio: null,
    niches: pickTags(input, "niches", allowedTags(input, "niches")),
    styles: pickTags(input, "styles", allowedTags(input, "styles")),
    tools: pickTags(input, "tools", allowedTags(input, "tools")),
    tips: ruleTips(input),
  };
}

/** Cuts text to max characters at a word boundary. */
export function clip(text: string, max: number): string {
  const t = text.trim().replace(/[ \t]+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > max * 0.6 ? cut.slice(0, space) : cut).replace(
    /[\s,;:]+$/,
    "",
  );
}

/** Applies limits to Claude's output; drops tags outside the allowed lists and unchanged text. */
export function sanitizeCoach(
  input: CoachInput,
  raw: CoachSuggestions,
): CoachSuggestions {
  const headline = raw.headline ? clip(raw.headline, HEADLINE_MAX) : "";
  const bio = raw.bio ? clip(raw.bio, BIO_MAX) : "";
  return {
    headline: headline && headline !== input.headline?.trim() ? headline : null,
    bio: bio && bio !== input.bio?.trim() ? bio : null,
    niches: pickTags(input, "niches", raw.niches),
    styles: pickTags(input, "styles", raw.styles),
    tools: pickTags(input, "tools", raw.tools),
    tips: raw.tips
      .map((t) => clip(t, 200))
      .filter(Boolean)
      .slice(0, 6),
  };
}

/** Current tags plus additions, de-duplicated, capped at TAGS_PER_FIELD. */
export function mergeTags(current: string[], additions: string[]): string[] {
  return dedupe([...current, ...additions])
    .filter((t) => t.length <= TAG_MAX)
    .slice(0, TAGS_PER_FIELD);
}
