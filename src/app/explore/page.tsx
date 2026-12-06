import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth";
import {
  discipline,
  DISCIPLINES,
  isDiscipline,
  type DisciplineSlug,
} from "@/lib/disciplines";
import {
  countryName,
  formatLocation,
  isCountryCode,
  type CountryCode,
} from "@/lib/geo";
import { REEL_COLUMNS, toPlayerReels, type ReelRow } from "@/lib/reels";
import { createClient } from "@/lib/supabase/server";
import { ExploreFeed } from "./explore-feed";
import { ExploreGrid } from "./explore-grid";
import { LocationFilter } from "./location-filter";
import type { ExploreEditor, ExploreFilters, ExploreItem } from "./types";
import { exploreHref, type ExploreView } from "./url";

export const metadata: Metadata = {
  title: "Explore reels",
  description:
    "Watch reels from video editors, motion designers, illustrators and 3D artists worldwide, and hire the one whose work fits.",
};

const one = (v: string | string[] | undefined) =>
  typeof v === "string" && v.trim() ? v.trim() : null;

export default function ExplorePage({ searchParams }: PageProps<"/explore">) {
  return (
    <main className="flex h-[calc(100dvh-4rem)] min-h-0 flex-none flex-col overflow-hidden">
      <h1 className="sr-only">Explore reels</h1>
      <Suspense fallback={<ExploreSkeleton />}>
        <ExploreBody searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function ExploreSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <div className="flex gap-2 px-4 py-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-11 w-24 rounded-pill bg-surface" />
        ))}
      </div>
      <div className="flex gap-2 px-4 pb-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-11 w-20 rounded-pill bg-surface" />
        ))}
      </div>
      <div className="flex flex-1 items-start justify-center p-4">
        <div className="aspect-[9/16] h-full max-h-full rounded-xl bg-surface" />
      </div>
    </div>
  );
}

const uniq = (values: (string | null | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) =>
    a.localeCompare(b),
  );

async function ExploreBody({
  searchParams,
}: Pick<PageProps<"/explore">, "searchParams">) {
  const params = await searchParams;
  const formatParam = one(params.format);
  const disciplineParam = one(params.discipline);
  const countryParam = one(params.country)?.toUpperCase() ?? null;
  const filters: ExploreFilters = {
    discipline: isDiscipline(disciplineParam) ? disciplineParam : null,
    country: isCountryCode(countryParam) ? countryParam : null,
    niche: one(params.niche),
    style: one(params.style),
    format:
      formatParam === "short" || formatParam === "long" ? formatParam : null,
  };
  const view: ExploreView = one(params.view) === "grid" ? "grid" : "feed";
  const startReelId = one(params.reel);

  const supabase = await createClient();

  // Light facet query over live reels: which disciplines, countries, niches and styles exist.
  const [viewer, { data: facetRows }] = await Promise.all([
    getViewer(),
    supabase
      .from("reels")
      .select(
        "editor_id, discipline, niche, style, format, editor_profiles(profiles!editor_profiles_user_id_fkey(country))",
      )
      .eq("status", "live")
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  const facets = (facetRows ?? []).map((r) => ({
    editorId: r.editor_id,
    discipline: r.discipline,
    niche: r.niche,
    style: r.style,
    format: r.format,
    country: r.editor_profiles?.profiles?.country ?? null,
  }));
  const inDiscipline = facets.filter(
    (f) => !filters.discipline || f.discipline === filters.discipline,
  );
  // Countries that have live reels (for the chosen discipline), plus the one picked.
  const countryCodes = uniq([
    ...inDiscipline.map((f) => f.country),
    filters.country,
  ]);
  const countries = countryCodes
    .map((code) => ({ code, name: countryName(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Niche/style/format chips come from reels matching the discipline and location,
  // so a niche or style never hides its own siblings.
  const scoped = inDiscipline.filter(
    (f) => !filters.country || f.country === filters.country,
  );
  const nicheOptions = uniq([...scoped.map((f) => f.niche), filters.niche]);
  const styleOptions = uniq([...scoped.map((f) => f.style), filters.style]);
  const formats = new Set(scoped.map((f) => f.format));
  if (filters.format) formats.add(filters.format);
  const countryEditorIds = filters.country
    ? [...new Set(scoped.map((f) => f.editorId))]
    : null;

  let rows: ReelRow[] = [];
  if (!countryEditorIds || countryEditorIds.length) {
    let query = supabase
      .from("reels")
      .select(REEL_COLUMNS)
      .eq("status", "live");
    if (filters.discipline) query = query.eq("discipline", filters.discipline);
    if (filters.niche) query = query.eq("niche", filters.niche);
    if (filters.style) query = query.eq("style", filters.style);
    if (filters.format) query = query.eq("format", filters.format);
    if (countryEditorIds) query = query.in("editor_id", countryEditorIds);
    const { data } = await query
      .order("created_at", { ascending: false })
      .limit(50);
    rows = data ?? [];
  }

  const reels = await toPlayerReels(supabase, rows);
  const editorIds = [...new Set(reels.map((r) => r.editorId))];

  const [{ data: editorRows }, { data: saveRows }] = await Promise.all([
    editorIds.length
      ? supabase
          .from("editor_profiles")
          .select(
            "user_id, handle, headline, rate_min_cents, primary_discipline, profiles!editor_profiles_user_id_fkey(name, avatar_url, country, city, timezone)",
          )
          .in("user_id", editorIds)
      : Promise.resolve({ data: [] as never[] }),
    viewer && editorIds.length
      ? supabase
          .from("saves")
          .select("editor_id")
          .eq("user_id", viewer.user.id)
          .in("editor_id", editorIds)
      : Promise.resolve({ data: [] as { editor_id: string }[] }),
  ]);

  const now = new Date();
  const editors = new Map<string, ExploreEditor>(
    (editorRows ?? []).map((e) => [
      e.user_id,
      {
        userId: e.user_id,
        handle: e.handle,
        name: e.profiles?.name ?? `@${e.handle}`,
        headline: e.headline,
        avatarUrl: e.profiles?.avatar_url ?? null,
        rateMinCents: e.rate_min_cents,
        primaryDiscipline: e.primary_discipline,
        country: e.profiles?.country ?? null,
        city: e.profiles?.city ?? null,
        timezone: e.profiles?.timezone ?? null,
        location: e.profiles ? formatLocation(e.profiles, now) : null,
      },
    ]),
  );
  const savedIds = new Set((saveRows ?? []).map((s) => s.editor_id));

  const items: ExploreItem[] = reels.flatMap((reel) => {
    const editor = editors.get(reel.editorId);
    return editor ? [{ reel, editor, saved: savedIds.has(editor.userId) }] : [];
  });

  const hasTagFilters = !!(filters.niche || filters.style || filters.format);
  const hasFilters = !!(hasTagFilters || filters.discipline || filters.country);
  const startIndex = Math.max(
    0,
    items.findIndex((i) => i.reel.id === startReelId),
  );

  // Switching discipline clears niche/style: their options depend on it.
  const withDiscipline = (discipline: DisciplineSlug | null) =>
    exploreHref({ ...filters, discipline, niche: null, style: null }, view);
  const locationHrefs: Record<string, string> = {
    "": exploreHref({ ...filters, country: null }, view),
  };
  for (const c of countries) {
    locationHrefs[c.code] = exploreHref(
      { ...filters, country: c.code as CountryCode },
      view,
    );
  }
  const hiddenParams: Record<string, string> = {};
  for (const key of ["discipline", "niche", "style", "format"] as const) {
    const v = filters[key];
    if (v) hiddenParams[key] = v;
  }
  if (view !== "feed") hiddenParams.view = view;

  const showTagRow =
    formats.size > 0 || nicheOptions.length > 0 || styleOptions.length > 0;

  return (
    <>
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <nav
          aria-label="Filter by discipline"
          className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none]"
        >
          <Chip
            href={withDiscipline(null)}
            selected={!filters.discipline}
            label="All creators"
          />
          {DISCIPLINES.map((d) => (
            <Chip
              key={d.slug}
              href={withDiscipline(d.slug)}
              selected={filters.discipline === d.slug}
              label={d.plural}
            />
          ))}
        </nav>
        <LocationFilter
          value={filters.country}
          options={countries}
          hrefs={locationHrefs}
          hidden={hiddenParams}
        />
        <ViewToggle filters={filters} view={view} />
      </div>

      {showTagRow && (
        <nav
          aria-label="Filter reels"
          className="flex gap-2 overflow-x-auto border-b border-border px-4 py-2 [scrollbar-width:none]"
        >
          <Chip
            href={exploreHref(
              { ...filters, niche: null, style: null, format: null },
              view,
            )}
            selected={!hasTagFilters}
            label="All"
          />
          {[...formats].sort().map((f) => (
            <Chip
              key={`format-${f}`}
              href={exploreHref(
                { ...filters, format: filters.format === f ? null : f },
                view,
              )}
              selected={filters.format === f}
              label={f === "short" ? "Short form" : "Long form"}
            />
          ))}
          {nicheOptions.map((n) => (
            <Chip
              key={`niche-${n}`}
              href={exploreHref(
                { ...filters, niche: filters.niche === n ? null : n },
                view,
              )}
              selected={filters.niche === n}
              label={n}
            />
          ))}
          {styleOptions.map((s) => (
            <Chip
              key={`style-${s}`}
              href={exploreHref(
                { ...filters, style: filters.style === s ? null : s },
                view,
              )}
              selected={filters.style === s}
              label={s}
            />
          ))}
        </nav>
      )}

      {items.length === 0 ? (
        <EmptyState filters={filters} hasFilters={hasFilters} />
      ) : view === "grid" ? (
        <ExploreGrid items={items} filters={filters} />
      ) : (
        <ExploreFeed
          // Restart the feed when filters change.
          key={exploreHref(filters, "feed")}
          items={items}
          startIndex={startIndex}
          signedIn={!!viewer}
          viewerId={viewer?.user.id ?? null}
        />
      )}
    </>
  );
}

function Chip({
  href,
  selected,
  label,
}: {
  href: string;
  selected: boolean;
  label: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={`flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-sm font-semibold whitespace-nowrap transition-colors ${
        selected
          ? "border-accent bg-accent text-on-accent"
          : "border-border text-text hover:border-text-muted"
      }`}
    >
      {label}
    </Link>
  );
}

function ViewToggle({
  filters,
  view,
}: {
  filters: ExploreFilters;
  view: ExploreView;
}) {
  const base =
    "flex h-11 w-11 items-center justify-center rounded-pill transition-colors";
  return (
    <div
      role="group"
      aria-label="Layout"
      className="flex shrink-0 rounded-pill border border-border p-0.5"
    >
      <Link
        href={exploreHref(filters, "feed")}
        scroll={false}
        aria-label="Feed view"
        aria-current={view === "feed" ? "page" : undefined}
        className={`${base} ${view === "feed" ? "bg-accent text-on-accent" : "text-text-muted hover:text-text"}`}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="6" y="3" width="12" height="18" rx="2" />
        </svg>
      </Link>
      <Link
        href={exploreHref(filters, "grid")}
        scroll={false}
        aria-label="Grid view"
        aria-current={view === "grid" ? "page" : undefined}
        className={`${base} ${view === "grid" ? "bg-accent text-on-accent" : "text-text-muted hover:text-text"}`}
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
          <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
          <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
        </svg>
      </Link>
    </div>
  );
}

function EmptyState({
  filters,
  hasFilters,
}: {
  filters: ExploreFilters;
  hasFilters: boolean;
}) {
  const who =
    discipline(filters.discipline)?.plural.toLowerCase() ?? "creators";
  const where = countryName(filters.country);
  const title = !hasFilters
    ? "No reels yet"
    : where && !filters.niche && !filters.style && !filters.format
      ? `No ${who} in ${where} yet`
      : "No reels match these filters";
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-text-muted"
        aria-hidden="true"
      >
        <rect x="6" y="3" width="12" height="18" rx="2" />
        <path d="M10 9.5v5l4-2.5z" />
      </svg>
      <h2 className="font-display text-xl font-bold">{title}</h2>
      <p className="max-w-sm text-text-muted">
        {hasFilters
          ? where
            ? "Try Anywhere: most creators on Ritmo.ai work remotely, worldwide."
            : `Try removing a filter to see more ${who}.`
          : "Video editors, motion designers, illustrators and 3D artists are uploading their first reels. Check back soon."}
      </p>
      {hasFilters && (
        <Link
          href="/explore"
          className="mt-2 flex min-h-11 items-center rounded-pill bg-accent px-5 font-bold text-on-accent"
        >
          Clear filters
        </Link>
      )}
    </div>
  );
}
