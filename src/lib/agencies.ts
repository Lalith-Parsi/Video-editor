/** End-to-end services an agency can offer (in addition to the creative disciplines). */
export const AGENCY_SERVICES = [
  { slug: "strategy", label: "Strategy" },
  { slug: "scripting", label: "Scripting" },
  { slug: "filming", label: "Filming / production" },
  { slug: "editing", label: "Editing" },
  { slug: "motion", label: "Motion graphics" },
  { slug: "animation", label: "Animation" },
  { slug: "illustration", label: "Illustration" },
  { slug: "3d", label: "3D" },
  { slug: "voiceover", label: "Voiceover" },
  { slug: "music", label: "Music & sound" },
  { slug: "localization", label: "Localization" },
  { slug: "delivery", label: "Delivery & publishing" },
] as const;

export type AgencyServiceSlug = (typeof AGENCY_SERVICES)[number]["slug"];
export const AGENCY_SERVICE_SLUGS = AGENCY_SERVICES.map((s) => s.slug) as [
  AgencyServiceSlug,
  ...AgencyServiceSlug[],
];

export function serviceLabel(slug: string): string {
  return AGENCY_SERVICES.find((s) => s.slug === slug)?.label ?? slug;
}

export const TEAM_SIZES = ["1-5", "6-15", "16-50", "51+"] as const;
export type TeamSize = (typeof TEAM_SIZES)[number];

export type TalentKind = "creator" | "agency";

/** Roles that own a public talent profile (reels, inbox, studio). */
export function isTalentRole(
  role: string | null | undefined,
): role is "editor" | "agency" {
  return role === "editor" || role === "agency";
}
