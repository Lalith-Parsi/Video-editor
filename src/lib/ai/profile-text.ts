import { disciplineLabel } from "@/lib/disciplines";
import { countryName } from "@/lib/geo";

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
