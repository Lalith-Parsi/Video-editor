// Fictional demo creators and hirers for local development and demos.
// Every name, handle, company and bio here is made up. Seeded accounts are flagged
// profiles.is_demo = true and must be removed (npm run db:seed:clear) before launch.
//
// Reel `key`s are stable ids used for the generated media file names in .cache/.
// A reel with `before` gets a second, desaturated "raw footage" clip paired to it.

export const DEMO_EMAIL_DOMAIN = "demo.ritmo.local";

/** @typedef {"video_editor"|"motion_designer"|"illustrator"|"3d_artist"|"blender_artist"} Discipline */

export const CREATORS = [
  // ---------------------------------------------------------------- video editors
  {
    handle: "ada_cuts_demo",
    name: "Adaeze Okonkwo-Bright",
    country: "NG",
    city: "Lagos",
    timezone: "Africa/Lagos",
    primary: "video_editor",
    secondary: ["motion_designer"],
    headline: "Retention-first YouTube editor for creators who post weekly",
    bio: "I cut talking-head and vlog content so viewers stay past the first 30 seconds: tight jump cuts, punchy captions and sound design that keeps the pace up. Five years editing for education and lifestyle channels. Send me raw footage on Monday, get a draft by Wednesday.",
    niches: ["YouTube", "Podcasts"],
    styles: ["Retention editing", "Captions", "Sound design"],
    tools: ["Premiere Pro", "After Effects", "CapCut"],
    languages: ["English", "Yoruba", "Igbo"],
    rate: 9000,
    turnaround: 3,
    availability: "available",
    reels: [
      { key: "ada-1", title: "Study vlog: 40 min down to 8", niche: "YouTube", style: "Retention editing", seconds: 7, before: true },
      { key: "ada-2", title: "Podcast clip with animated captions", niche: "Podcasts", style: "Captions", seconds: 6 },
      { key: "ada-3", title: "Channel trailer recut", niche: "YouTube", style: "Fast cuts", seconds: 5 },
    ],
  },
  {
    handle: "rafa_grade_demo",
    name: "Rafael Moreira Tavane",
    country: "BR",
    city: "São Paulo",
    timezone: "America/Sao_Paulo",
    primary: "video_editor",
    secondary: [],
    headline: "Music video editor and colourist, rhythm-cut and graded",
    bio: "Editing and grading music videos for independent artists across Brazil and Portugal. I cut on the beat, build the grade in Resolve and deliver vertical cut-downs for Reels and TikTok with every project.",
    niches: ["Music videos", "Ads"],
    styles: ["Color grade", "Cinematic", "Fast cuts"],
    tools: ["DaVinci Resolve", "Premiere Pro"],
    languages: ["Portuguese", "English", "Spanish"],
    rate: 25000,
    turnaround: 7,
    availability: "limited",
    reels: [
      { key: "rafa-1", title: "Night drive: graded music video", niche: "Music videos", style: "Color grade", seconds: 8, before: true },
      { key: "rafa-2", title: "Sneaker drop ad, 15 s cut", niche: "Ads", style: "Fast cuts", seconds: 6 },
    ],
  },
  {
    handle: "mira_weddings_demo",
    name: "Mirabel Santiago-Cruz",
    country: "PH",
    city: "Cebu City",
    timezone: "Asia/Manila",
    primary: "video_editor",
    secondary: [],
    headline: "Wedding films and same-day edits that make families cry",
    bio: "Cinematic wedding highlight films, same-day edits and reception reels. I work from your multicam footage and licensed music library and deliver a 3-minute highlight plus a 60-second vertical teaser.",
    niches: ["Weddings", "Documentary"],
    styles: ["Cinematic", "Color grade", "Sound design"],
    tools: ["Final Cut Pro", "DaVinci Resolve"],
    languages: ["English", "Filipino", "Cebuano"],
    rate: 15000,
    turnaround: 10,
    availability: "available",
    reels: [
      { key: "mira-1", title: "Beach ceremony highlight teaser", niche: "Weddings", style: "Cinematic", seconds: 7 },
      { key: "mira-2", title: "Same-day edit, reception opener", niche: "Weddings", style: "Sound design", seconds: 6 },
    ],
  },

  // ---------------------------------------------------------------- motion designers
  {
    handle: "kinetic_kofi_demo",
    name: "Kofi Mensah-Adjei",
    country: "KE",
    city: "Nairobi",
    timezone: "Africa/Nairobi",
    primary: "motion_designer",
    secondary: ["illustrator"],
    headline: "Explainer animation and kinetic type for fintech and SaaS",
    bio: "I turn product flows and dense ideas into 30–90 second explainers. Script polish, styleframes, animation and Lottie exports for your app. Clients in Nairobi, London and Toronto.",
    niches: ["Explainers", "UI animation"],
    styles: ["Kinetic typography", "2D animation", "Infographics"],
    tools: ["After Effects", "Lottie", "Rive"],
    languages: ["English", "Swahili"],
    rate: 30000,
    turnaround: 10,
    availability: "available",
    reels: [
      { key: "kofi-1", title: "Mobile wallet explainer", niche: "Explainers", style: "2D animation", seconds: 8, before: true },
      { key: "kofi-2", title: "Kinetic type: launch announcement", niche: "Ads", style: "Kinetic typography", seconds: 6 },
      { key: "kofi-3", title: "Onboarding micro-interactions", niche: "UI animation", style: "Infographics", seconds: 5 },
    ],
  },
  {
    handle: "zofia_motion_demo",
    name: "Zofia Wrzesińska-Lark",
    country: "PL",
    city: "Kraków",
    timezone: "Europe/Warsaw",
    primary: "motion_designer",
    secondary: ["3d_artist"],
    headline: "Title sequences and logo animation with a bold graphic edge",
    bio: "Motion designer for festivals, studios and indie games. Title sequences, logo stings and channel branding packages, from styleframes to final render. Comfortable mixing 2D with simple Cinema 4D scenes.",
    niches: ["Title sequences", "Logo animation"],
    styles: ["Kinetic typography", "2D animation"],
    tools: ["After Effects", "Cinema 4D"],
    languages: ["Polish", "English", "German"],
    rate: 40000,
    turnaround: 14,
    availability: "limited",
    reels: [
      { key: "zofia-1", title: "Film festival title sequence", niche: "Title sequences", style: "Kinetic typography", seconds: 8 },
      { key: "zofia-2", title: "Logo sting for an indie studio", niche: "Logo animation", style: "2D animation", seconds: 5 },
    ],
  },
  {
    handle: "lupe_anima_demo",
    name: "Guadalupe Ferrán Ortiz",
    country: "MX",
    city: "Guadalajara",
    timezone: "America/Mexico_City",
    primary: "motion_designer",
    secondary: ["illustrator"],
    headline: "Character animator: frame-by-frame loops for music and ads",
    bio: "Hand-drawn character animation and looping GIF-style pieces for musicians and brands. I storyboard, animate frame by frame in Toon Boom and composite in After Effects.",
    niches: ["Music videos", "Ads"],
    styles: ["Character animation", "Frame by frame"],
    tools: ["Toon Boom", "After Effects"],
    languages: ["Spanish", "English"],
    rate: 35000,
    turnaround: 21,
    availability: "booked",
    reels: [
      { key: "lupe-1", title: "Dancing cactus loop for a single", niche: "Music videos", style: "Frame by frame", seconds: 6 },
      { key: "lupe-2", title: "Mascot walk cycle", niche: "Ads", style: "Character animation", seconds: 5 },
    ],
  },

  // ---------------------------------------------------------------- illustrators
  {
    handle: "priya_inks_demo",
    name: "Priyanka Venkatraman",
    country: "IN",
    city: "Bengaluru",
    timezone: "Asia/Kolkata",
    primary: "illustrator",
    secondary: ["motion_designer"],
    headline: "Editorial and children's book illustrator, flat and playful",
    bio: "Illustrations for magazines, newsletters and picture books. Bright flat colour, clean shapes and characters with lots of personality. I can deliver layered files ready for animation.",
    niches: ["Editorial", "Children's books"],
    styles: ["Flat", "Vector"],
    tools: ["Procreate", "Illustrator"],
    languages: ["English", "Tamil", "Hindi"],
    rate: 12000,
    turnaround: 7,
    availability: "available",
    reels: [
      { key: "priya-1", title: "Picture book spread, process timelapse", niche: "Children's books", style: "Flat", seconds: 7 },
      { key: "priya-2", title: "Editorial cover: city at dawn", niche: "Editorial", style: "Vector", seconds: 6 },
    ],
  },
  {
    handle: "dewi_draws_demo",
    name: "Dewi Anggraeni Putri",
    country: "ID",
    city: "Yogyakarta",
    timezone: "Asia/Jakarta",
    primary: "illustrator",
    secondary: [],
    headline: "Character design and YouTube thumbnails that get clicked",
    bio: "Character sheets for games and webtoons, and bold, readable thumbnails for gaming and education channels. Line art to full colour, with quick revision rounds.",
    niches: ["Character design", "Thumbnails"],
    styles: ["Comic", "Line art"],
    tools: ["Clip Studio Paint", "Photoshop"],
    languages: ["Indonesian", "English", "Javanese"],
    rate: 6000,
    turnaround: 4,
    availability: "available",
    reels: [
      { key: "dewi-1", title: "Character turnaround: forest ranger", niche: "Character design", style: "Line art", seconds: 6 },
      { key: "dewi-2", title: "Thumbnail series for a gaming channel", niche: "Thumbnails", style: "Comic", seconds: 5 },
      { key: "dewi-3", title: "Webtoon panel colouring", niche: "Storyboards", style: "Comic", seconds: 6 },
    ],
  },

  // ---------------------------------------------------------------- 3D artists
  {
    handle: "hiro_render_demo",
    name: "Hiroshi Tanabe-Wells",
    country: "JP",
    city: "Osaka",
    timezone: "Asia/Tokyo",
    primary: "3d_artist",
    secondary: ["motion_designer"],
    headline: "Product renders and hard-surface 3D for consumer tech",
    bio: "Photoreal product visualisation for hardware launches: turntables, exploded views and hero shots. Modelling from CAD or reference photos, lighting and lookdev, final comp.",
    niches: ["Product renders", "VFX"],
    styles: ["Photoreal", "Hard surface"],
    tools: ["Cinema 4D", "Houdini", "Unreal Engine"],
    languages: ["Japanese", "English"],
    rate: 60000,
    turnaround: 14,
    availability: "limited",
    reels: [
      { key: "hiro-1", title: "Wireless earbuds turntable", niche: "Product renders", style: "Photoreal", seconds: 8, before: true },
      { key: "hiro-2", title: "Exploded view: smart speaker", niche: "Product renders", style: "Hard surface", seconds: 7 },
    ],
  },
  {
    handle: "amira_3d_demo",
    name: "Amira Soliman Haddad",
    country: "EG",
    city: "Cairo",
    timezone: "Africa/Cairo",
    primary: "3d_artist",
    secondary: [],
    headline: "Architectural visualisation and calm, lived-in interiors",
    bio: "Interior and exterior archviz for developers and studios. I model from plans, dress scenes and deliver stills plus short walkthrough animations for social.",
    niches: ["Architectural viz", "Environments"],
    styles: ["Photoreal", "Stylized"],
    tools: ["3ds Max", "Unreal Engine"],
    languages: ["Arabic", "English", "French"],
    rate: 45000,
    turnaround: 12,
    availability: "available",
    reels: [
      { key: "amira-1", title: "Courtyard villa walkthrough", niche: "Architectural viz", style: "Photoreal", seconds: 8, before: true },
      { key: "amira-2", title: "Stylized café interior", niche: "Environments", style: "Stylized", seconds: 6 },
    ],
  },

  // ---------------------------------------------------------------- Blender artists
  {
    handle: "tiago_nodes_demo",
    name: "Tiago Valadares Reis",
    country: "PT",
    city: "Porto",
    timezone: "Europe/Lisbon",
    primary: "blender_artist",
    secondary: ["motion_designer"],
    headline: "Geometry nodes and abstract loops for brands and music",
    bio: "Procedural Blender work: abstract loops, satisfying simulations and branded motion graphics built with geometry nodes. Square, vertical and widescreen deliverables from the same setup.",
    niches: ["Abstract loops", "Motion graphics"],
    styles: ["Geometry nodes", "Stylized"],
    tools: ["Blender", "Houdini"],
    languages: ["Portuguese", "English"],
    rate: 28000,
    turnaround: 8,
    availability: "available",
    reels: [
      { key: "tiago-1", title: "Procedural ribbon loop", niche: "Abstract loops", style: "Geometry nodes", seconds: 6 },
      { key: "tiago-2", title: "Brand pattern in motion", niche: "Motion graphics", style: "Geometry nodes", seconds: 7 },
      { key: "tiago-3", title: "Satisfying cube cascade", niche: "Abstract loops", style: "Stylized", seconds: 5 },
    ],
  },
  {
    handle: "noor_lowpoly_demo",
    name: "Noor Callaghan-Reyes",
    country: "CA",
    city: "Vancouver",
    timezone: "America/Vancouver",
    primary: "blender_artist",
    secondary: ["3d_artist", "illustrator"],
    headline: "Low-poly game assets and toon-shaded characters",
    bio: "Game-ready low-poly props, environments and characters with clean topology and hand-painted textures. Toon-shaded turntables for your store page or pitch deck.",
    niches: ["Game assets", "Characters"],
    styles: ["Low poly", "Toon shading"],
    tools: ["Blender", "Substance Painter", "Unreal Engine"],
    languages: ["English", "French"],
    rate: 20000,
    turnaround: 9,
    availability: "limited",
    reels: [
      { key: "noor-1", title: "Low-poly island diorama", niche: "Environments", style: "Low poly", seconds: 7 },
      { key: "noor-2", title: "Toon-shaded fox turntable", niche: "Characters", style: "Toon shading", seconds: 6 },
    ],
  },
];

export const HIRERS = [
  {
    handle: "hirer_marlowe_demo",
    name: "Marlowe Ekwueme",
    company: "Brightwater Learning (demo)",
    country: "GB",
    city: "Manchester",
    timezone: "Europe/London",
  },
  {
    handle: "hirer_sakura_demo",
    name: "Sakura Lindqvist",
    company: "Northpine Games (demo)",
    country: "SE",
    city: "Malmö",
    timezone: "Europe/Stockholm",
  },
];

/** Every reel to generate media for, with the owner and discipline attached. */
export function allReels() {
  const out = [];
  for (const c of CREATORS) {
    for (const r of c.reels) {
      out.push({ ...r, handle: c.handle, discipline: r.discipline ?? c.primary, variant: "after" });
      if (r.before) {
        out.push({
          ...r,
          key: `${r.key}-before`,
          title: `${r.title} (raw)`,
          handle: c.handle,
          discipline: r.discipline ?? c.primary,
          variant: "before",
          baseKey: r.key,
        });
      }
    }
  }
  return out;
}

export function initials(name) {
  return name
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");
}
