/**
 * Creative disciplines. Mirrors the `disciplines` table (slug, label, sort): add a row there
 * and an entry here to introduce a new one.
 */
export const DISCIPLINES = [
  {
    slug: "video_editor",
    label: "Video editor",
    plural: "Video editors",
    niches: [
      "YouTube",
      "Gaming",
      "Podcasts",
      "Ads",
      "Weddings",
      "Music videos",
      "Documentary",
      "Real estate",
    ],
    styles: [
      "Fast cuts",
      "Captions",
      "Color grade",
      "Sound design",
      "Cinematic",
      "Retention editing",
    ],
    tools: [
      "Premiere Pro",
      "DaVinci Resolve",
      "Final Cut Pro",
      "After Effects",
      "CapCut",
    ],
  },
  {
    slug: "motion_designer",
    label: "Motion designer / Animator",
    plural: "Motion designers & animators",
    niches: [
      "Explainers",
      "Ads",
      "Title sequences",
      "Logo animation",
      "UI animation",
      "Music videos",
    ],
    styles: [
      "2D animation",
      "Kinetic typography",
      "Character animation",
      "Infographics",
      "Frame by frame",
    ],
    tools: ["After Effects", "Cinema 4D", "Rive", "Toon Boom", "Lottie"],
  },
  {
    slug: "illustrator",
    label: "Illustrator",
    plural: "Illustrators",
    niches: [
      "Editorial",
      "Character design",
      "Storyboards",
      "Children's books",
      "Packaging",
      "Thumbnails",
    ],
    styles: ["Flat", "Line art", "Painterly", "Comic", "Watercolor", "Vector"],
    tools: [
      "Procreate",
      "Photoshop",
      "Illustrator",
      "Clip Studio Paint",
      "Krita",
    ],
  },
  {
    slug: "3d_artist",
    label: "3D artist",
    plural: "3D artists",
    niches: [
      "Product renders",
      "Characters",
      "Environments",
      "Architectural viz",
      "Game assets",
      "VFX",
    ],
    styles: ["Photoreal", "Stylized", "Low poly", "Hard surface", "Sculpting"],
    tools: [
      "Cinema 4D",
      "Maya",
      "3ds Max",
      "ZBrush",
      "Houdini",
      "Unreal Engine",
    ],
  },
  {
    slug: "blender_artist",
    label: "Blender artist",
    plural: "Blender artists",
    niches: [
      "Product renders",
      "Characters",
      "Environments",
      "Motion graphics",
      "Game assets",
      "Abstract loops",
    ],
    styles: [
      "Photoreal",
      "Stylized",
      "Geometry nodes",
      "Low poly",
      "Toon shading",
    ],
    tools: ["Blender", "Substance Painter", "Unreal Engine", "Houdini"],
  },
] as const;

export type DisciplineSlug = (typeof DISCIPLINES)[number]["slug"];

export const DISCIPLINE_SLUGS = DISCIPLINES.map((d) => d.slug) as [
  DisciplineSlug,
  ...DisciplineSlug[],
];

export function isDiscipline(value: unknown): value is DisciplineSlug {
  return (
    typeof value === "string" &&
    (DISCIPLINE_SLUGS as readonly string[]).includes(value)
  );
}

export function discipline(slug: string | null | undefined) {
  return DISCIPLINES.find((d) => d.slug === slug) ?? null;
}

export function disciplineLabel(
  slug: string | null | undefined,
): string | null {
  return discipline(slug)?.label ?? null;
}

/** Suggested niches/styles/tools for a set of disciplines (primary first), de-duplicated. */
export function suggestionsFor(
  slugs: (string | null | undefined)[],
  kind: "niches" | "styles" | "tools",
): string[] {
  const out = new Set<string>();
  for (const s of slugs)
    for (const v of discipline(s)?.[kind] ?? []) out.add(v);
  return [...out];
}
