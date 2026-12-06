// Shared by the app and scripts/ai/backfill: relative .ts imports only, no server-only.
import { serviceLabel } from "../agencies.ts";
import { disciplineLabel } from "../disciplines.ts";
import { countryName } from "../geo.ts";

/** The text we embed for a creator. Keep it descriptive; order matters little. */
export function creatorEmbeddingText(p: {
  primaryDiscipline: string | null;
  secondaryDisciplines?: string[] | null;
  headline?: string | null;
  bio?: string | null;
  niches?: string[] | null;
  styles?: string[] | null;
  tools?: string[] | null;
  languages?: string[] | null;
  city?: string | null;
  country?: string | null;
  rateMinCents?: number | null;
  reelTitles?: string[] | null;
}): string {
  const disciplines = [p.primaryDiscipline, ...(p.secondaryDisciplines ?? [])]
    .map((d) => disciplineLabel(d))
    .filter(Boolean);
  const lines = [
    disciplines.length ? `Creator: ${disciplines.join(", ")}.` : null,
    p.headline ? `${p.headline}.` : null,
    p.niches?.length ? `Works on: ${p.niches.join(", ")}.` : null,
    p.styles?.length ? `Style: ${p.styles.join(", ")}.` : null,
    p.tools?.length ? `Tools: ${p.tools.join(", ")}.` : null,
    p.reelTitles?.length
      ? `Portfolio: ${p.reelTitles.slice(0, 6).join("; ")}.`
      : null,
    p.bio ? p.bio.slice(0, 600) : null,
    p.languages?.length ? `Languages: ${p.languages.join(", ")}.` : null,
    p.city || p.country
      ? `Based in ${[p.city, countryName(p.country)].filter(Boolean).join(", ")}.`
      : null,
    p.rateMinCents != null
      ? `Starting rate ${Math.round(p.rateMinCents / 100)} USD.`
      : null,
  ];
  return lines.filter(Boolean).join(" ");
}

/** The text we embed for what a hirer is looking for. */
export function hirerNeedsEmbeddingText(n: {
  description: string;
  disciplines?: string[] | null;
}): string {
  const disciplines = (n.disciplines ?? [])
    .map((d) => disciplineLabel(d))
    .filter(Boolean);
  return [
    disciplines.length ? `Looking for: ${disciplines.join(", ")}.` : null,
    n.description,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Full text for a talent profile (creator or agency), as stored in creator_embeddings. */
export function talentEmbeddingText(
  ep: {
    kind: string;
    headline: string | null;
    bio: string | null;
    niches: string[];
    styles: string[];
    tools: string[];
    languages: string[];
    services: string[];
    rate_min_cents: number | null;
    primary_discipline: string | null;
    secondary_disciplines: string[];
    profiles: {
      name: string | null;
      city: string | null;
      country: string | null;
    } | null;
  },
  reels: { title: string; niche: string | null; style: string | null }[],
): string {
  return [
    ep.kind === "agency"
      ? `Full-service agency${ep.profiles?.name ? ` ${ep.profiles.name}` : ""}.`
      : null,
    ep.services.length
      ? `Services: ${ep.services.map(serviceLabel).join(", ")}.`
      : null,
    creatorEmbeddingText({
      primaryDiscipline: ep.primary_discipline,
      secondaryDisciplines: ep.secondary_disciplines,
      headline: ep.headline,
      bio: ep.bio,
      niches: ep.niches,
      styles: ep.styles,
      tools: ep.tools,
      languages: ep.languages,
      city: ep.profiles?.city,
      country: ep.profiles?.country,
      rateMinCents: ep.rate_min_cents,
      reelTitles: reels.map((r) =>
        [r.title, r.niche, r.style].filter(Boolean).join(" - "),
      ),
    }),
  ]
    .filter(Boolean)
    .join(" ");
}

/** Select string for editor_profiles that talentEmbeddingText needs. */
export const TALENT_TEXT_COLUMNS =
  "user_id, kind, headline, bio, niches, styles, tools, languages, services, rate_min_cents, primary_discipline, secondary_disciplines, profiles!editor_profiles_user_id_fkey(name, city, country)";
