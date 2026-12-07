import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { disciplineLabel } from "@/lib/disciplines";
import type { Database } from "@/lib/supabase/database.types";
import { claudeJson } from "../claude-json";
import {
  BIO_MAX,
  HEADLINE_MAX,
  allowedTags,
  coachDisciplines,
  ruleCoach,
  sanitizeCoach,
  type CoachInput,
  type CoachSuggestions,
} from "./profile-coach-rules";

export {
  ruleCoach,
  type CoachInput,
  type CoachSuggestions,
} from "./profile-coach-rules";

/**
 * AI feature: "Improve my profile" on /settings/profile. Claude rewrites the headline and
 * bio from facts already on the profile and suggests tags from a closed list; falls back to
 * rule-based tag suggestions and tips when Claude is unavailable or declines.
 */
export const FEATURE = "profile_coach";

const OutputSchema = z.object({
  headline: z.string(),
  bio: z.string(),
  niches: z.array(z.string()),
  styles: z.array(z.string()),
  tools: z.array(z.string()),
  tips: z.array(z.string()),
});

const stringArray = { type: "array", items: { type: "string" } } as const;

const OUTPUT_JSON_SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string" },
    bio: { type: "string" },
    niches: stringArray,
    styles: stringArray,
    tools: stringArray,
    tips: stringArray,
  },
  required: ["headline", "bio", "niches", "styles", "tools", "tips"],
  additionalProperties: false,
} as const;

const SYSTEM = `You are the profile coach on Ritmo.ai, a reel-first marketplace where people hire video editors, motion designers, illustrators, 3D and Blender artists, and full-service agencies.
Improve the talent's profile so hirers understand quickly what they make and for whom.
Rules:
- Use only facts present in the profile and reel list you are given. Never invent clients, brands, awards, years of experience, numbers, results or locations.
- headline: one line, at most ${HEADLINE_MAX} characters, plain and specific (discipline + niches/styles). No emoji, no exclamation marks, no hashtags.
- bio: at most ${BIO_MAX} characters, 2 to 4 sentences, written in the first person ("I" for a creator, "we" for an agency). Keep any facts from the current bio; do not add new ones.
- niches, styles, tools: tags to ADD, chosen only from the allowed lists given, never ones the profile already has. Return an empty array if nothing fits.
- tips: up to 5 short, concrete actions the talent can take themselves (e.g. upload more reels, tag reels, add languages). No tips that require inventing facts.
- If the current headline or bio is already good, return it unchanged.`;

function describe(input: CoachInput): string {
  const disciplines = coachDisciplines(input)
    .map((d) => disciplineLabel(d) ?? d)
    .join(", ");
  const list = (v: string[]) => (v.length ? v.join(", ") : "(none)");
  const reels = input.reels.length
    ? input.reels
        .slice(0, 20)
        .map(
          (r) =>
            `- "${r.title}"${r.discipline ? ` [${disciplineLabel(r.discipline) ?? r.discipline}]` : ""}${r.niche ? ` niche: ${r.niche}` : ""}${r.style ? ` style: ${r.style}` : ""}`,
        )
        .join("\n")
    : "(no reels yet)";
  return `Profile type: ${input.kind}
Disciplines: ${disciplines || "(none)"}
Current headline: ${input.headline?.trim() || "(empty)"}
Current bio: ${input.bio?.trim() || "(empty)"}
Niches: ${list(input.niches)}
Styles: ${list(input.styles)}
Tools: ${list(input.tools)}
Languages: ${list(input.languages)}
${input.kind === "agency" ? `Services: ${list(input.services)}\n` : ""}
Reels (${input.reels.length}):
${reels}

Allowed niches: ${list(allowedTags(input, "niches"))}
Allowed styles: ${list(allowedTags(input, "styles"))}
Allowed tools: ${list(allowedTags(input, "tools"))}`;
}

export type CoachResult = {
  suggestions: CoachSuggestions;
  source: "claude" | "rules";
};

export async function coachProfile(
  supabase: SupabaseClient<Database>,
  userId: string,
  input: CoachInput,
): Promise<CoachResult> {
  const result = await claudeJson({
    supabase,
    userId,
    feature: FEATURE,
    system: SYSTEM,
    prompt: describe(input),
    schema: OUTPUT_JSON_SCHEMA,
    validate: OutputSchema,
    effort: "medium",
  });
  if (!result.ok) return { suggestions: ruleCoach(input), source: "rules" };

  const suggestions = sanitizeCoach(input, result.data);
  // Keep rule-based tips Claude didn't cover so nothing obvious is lost.
  if (suggestions.tips.length === 0) suggestions.tips = ruleCoach(input).tips;
  return { suggestions, source: "claude" };
}
