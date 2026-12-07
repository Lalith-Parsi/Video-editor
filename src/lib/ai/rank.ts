/**
 * Pure ranking for AI matchmaking: vector similarity + hard filters + boosts.
 * No I/O here so it can be unit-tested with fixed numbers.
 */
import { disciplineLabel } from "../disciplines.ts";

export type RankCandidate = {
  id: string;
  /** cosine similarity from pgvector, -1..1 (in practice ~0..0.8) */
  similarity: number;
  disciplines: string[]; // primary first
  rateMinCents: number | null;
  availability: string | null; // 'available' | 'limited' | 'booked'
  utcOffsetMinutes: number | null;
  reelCount: number;
  isDemo: boolean;
  /** overlapping topics (niches/styles/tools) with what the viewer asked for */
  sharedTopics?: string[];
};

export type RankContext = {
  wantedDisciplines: string[];
  budgetMaxCents: number | null;
  viewerUtcOffsetMinutes: number | null;
  includeDemo: boolean;
};

export type RankedMatch = RankCandidate & { score: number; reasons: string[] };

export const WEIGHTS = {
  similarity: 1,
  disciplinePrimary: 0.25,
  disciplineSecondary: 0.12,
  withinBudget: 0.1,
  overBudget: -0.15,
  available: 0.06,
  booked: -0.2,
  timezoneClose: 0.05, // within 3 hours
  hasReels: 0.05,
  noReels: -0.08,
} as const;

export function rankCandidates(
  candidates: RankCandidate[],
  ctx: RankContext,
  limit = 6,
): RankedMatch[] {
  const wanted = new Set(ctx.wantedDisciplines);

  return candidates
    .filter((c) => ctx.includeDemo || !c.isDemo)
    .map((c) => {
      let score = WEIGHTS.similarity * c.similarity;
      const reasons: string[] = [];

      const [primary, ...secondary] = c.disciplines;
      if (wanted.size > 0) {
        if (primary && wanted.has(primary)) {
          score += WEIGHTS.disciplinePrimary;
          reasons.push(disciplineLabel(primary) ?? primary);
        } else {
          const hit = secondary.find((d) => wanted.has(d));
          if (hit) {
            score += WEIGHTS.disciplineSecondary;
            reasons.push(
              `Also a ${(disciplineLabel(hit) ?? hit).toLowerCase()}`,
            );
          }
        }
      }

      if (c.sharedTopics?.length) {
        reasons.push(`Shares ${c.sharedTopics.slice(0, 2).join(", ")}`);
      }

      if (ctx.budgetMaxCents != null && c.rateMinCents != null) {
        if (c.rateMinCents <= ctx.budgetMaxCents) {
          score += WEIGHTS.withinBudget;
          reasons.push("Within your budget");
        } else {
          score += WEIGHTS.overBudget;
        }
      }

      if (c.availability === "available") {
        score += WEIGHTS.available;
        reasons.push("Available now");
      } else if (c.availability === "booked") {
        score += WEIGHTS.booked;
      }

      if (
        ctx.viewerUtcOffsetMinutes != null &&
        c.utcOffsetMinutes != null &&
        Math.abs(ctx.viewerUtcOffsetMinutes - c.utcOffsetMinutes) <= 180
      ) {
        score += WEIGHTS.timezoneClose;
        reasons.push("Close to your time zone");
      }

      score += c.reelCount > 0 ? WEIGHTS.hasReels : WEIGHTS.noReels;

      return { ...c, score, reasons };
    })
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, limit);
}

/** "Shares 3D product renders · Within your budget" */
export function ruleBasedReason(
  match: Pick<RankedMatch, "reasons" | "similarity">,
): string {
  const parts = match.reasons.slice(0, 3);
  if (parts.length === 0) {
    return match.similarity > 0.35
      ? "Closely matches what you described"
      : "Related to what you described";
  }
  return parts.join(" · ");
}

/** Topics from `pool` that appear in `text` (case-insensitive, whole phrase). */
export function sharedTopics(text: string, pool: string[]): string[] {
  const hay = text.toLowerCase();
  const out: string[] = [];
  for (const t of pool) {
    const needle = t.toLowerCase().trim();
    if (needle.length >= 3 && hay.includes(needle) && !out.includes(t))
      out.push(t);
  }
  return out;
}

/**
 * Disciplines implied by free text, most specific first, when the viewer didn't pick any.
 * Only the first matching group is used so "Blender product animations" means 3D/Blender,
 * not also motion design.
 */
const DISCIPLINE_HINTS: { pattern: RegExp; disciplines: string[] }[] = [
  { pattern: /\bblender\b/i, disciplines: ["blender_artist", "3d_artist"] },
  {
    pattern: /\b(3d|cgi|render(s|ing)?|cinema ?4d|maya|houdini|unreal)\b/i,
    disciplines: ["3d_artist", "blender_artist"],
  },
  {
    pattern:
      /\b(illustrat\w*|drawing|storyboard\w*|comic\w*|character design)\b/i,
    disciplines: ["illustrator"],
  },
  {
    pattern: /\b(animat\w*|motion|explainer\w*|after effects|kinetic)\b/i,
    disciplines: ["motion_designer"],
  },
  {
    pattern:
      /\b(edit\w*|youtube|podcast\w*|wedding\w*|vlog\w*|shorts|tiktok|reels?)\b/i,
    disciplines: ["video_editor"],
  },
];

export function inferDisciplines(text: string): string[] {
  return DISCIPLINE_HINTS.find((h) => h.pattern.test(text))?.disciplines ?? [];
}
