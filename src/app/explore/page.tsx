import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RecommendedTalent } from "@/components/ai/recommended-talent";
import {
  keywordScore,
  searchKeywords,
} from "@/lib/ai/features/smart-search-rules";
import {
  AGENCY_SERVICES,
  AGENCY_SERVICE_SLUGS,
  serviceLabel,
  type AgencyServiceSlug,
  type TalentKind,
} from "@/lib/agencies";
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
import { AgencyGrid } from "./agency-grid";
import { BudgetFilter } from "./budget-filter";
import { ExploreFeed } from "./explore-feed";
import { ExploreGrid } from "./explore-grid";
import { LocationFilter } from "./location-filter";
import {
  likeLiteral,
  readSearch,
  searchChips,
  semanticScores,
  toExploreSearch,
  type ActiveSearch,
  type SearchMode,
} from "./search";
import { SearchBar } from "./search-bar";
import {
  BUDGET_CAPS,
  isBudgetCap,
  type AgencyCard,
  type ExploreEditor,
  type ExploreFilters,
  type ExploreItem,
} from "./types";
import {
  defaultView,
  emptyFilters,
  exploreHref,
  isSearchKey,
  type ExploreSearch,
  type ExploreView,
  type SearchKey,
} from "./url";

export const metadata: Metadata = {
  title: "Explore reels",
  description:
    "Watch reels from video editors, motion designers, illustrators, 3D artists and full-service agencies worldwide, and hire the one whose work fits.",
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

// Live reels joined to their owner's kind, so each view only shows its own talent.
const CREATOR_REEL_COLUMNS =
  `${REEL_COLUMNS}, editor_profiles!inner(kind)` as const;

type Client = Awaited<ReturnType<typeof createClient>>;

const startIndexOf = (items: ExploreItem[], reelId: string | null) =>
  Math.max(
    0,
    items.findIndex((i) => i.reel.id === reelId),
  );

/** Turns reel rows into feed items: player reels plus their owner's card data and save state. */
async function loadItems(
  supabase: Client,
  rows: ReelRow[],
  viewerId: string | null,
): Promise<{ items: ExploreItem[] }> {
  const reels = await toPlayerReels(supabase, rows);
  const editorIds = [...new Set(reels.map((r) => r.editorId))];

  const [{ data: editorRows }, { data: saveRows }] = await Promise.all([
    editorIds.length
      ? supabase
          .from("editor_profiles")
          .select(
            "user_id, kind, handle, headline, rate_min_cents, budget_min_cents, primary_discipline, profiles!editor_profiles_user_id_fkey(name, avatar_url, country, city, timezone)",
          )
          .in("user_id", editorIds)
      : Promise.resolve({ data: [] as never[] }),
    viewerId && editorIds.length
      ? supabase
          .from("saves")
          .select("editor_id")
          .eq("user_id", viewerId)
          .in("editor_id", editorIds)
      : Promise.resolve({ data: [] as { editor_id: string }[] }),
  ]);

  const now = new Date();
  const editors = new Map<string, ExploreEditor>(
    (editorRows ?? []).map((e) => {
      const kind: TalentKind = e.kind === "agency" ? "agency" : "creator";
      return [
        e.user_id,
        {
          userId: e.user_id,
          kind,
          handle: e.handle,
          name: e.profiles?.name ?? `@${e.handle}`,
          headline: e.headline,
          avatarUrl: e.profiles?.avatar_url ?? null,
          rateMinCents:
            kind === "agency" ? e.budget_min_cents : e.rate_min_cents,
          primaryDiscipline: e.primary_discipline,
          country: e.profiles?.country ?? null,
          city: e.profiles?.city ?? null,
          timezone: e.profiles?.timezone ?? null,
          location: e.profiles ? formatLocation(e.profiles, now) : null,
        },
      ];
    }),
  );
  const savedIds = new Set((saveRows ?? []).map((s) => s.editor_id));

  const items: ExploreItem[] = reels.flatMap((reel) => {
    const editor = editors.get(reel.editorId);
    return editor ? [{ reel, editor, saved: savedIds.has(editor.userId) }] : [];
  });
  return { items };
}

const uniq = (values: (string | null | undefined)[]) =>
  [...new Set(values.filter((v): v is string => !!v))].sort((a, b) =>
    a.localeCompare(b),
  );

/** Intersection of two optional id lists (null = no constraint). */
const intersect = (a: string[] | null, b: string[] | null): string[] | null =>
  a && b ? a.filter((id) => b.includes(id)) : (a ?? b);

/** Stable sort by score, highest first (missing scores last). */
function byScore<T>(list: T[], score: (t: T) => number | undefined): T[] {
  return list
    .map((t, i) => ({ t, i, s: score(t) ?? Number.NEGATIVE_INFINITY }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.t);
}

/** Search UI pieces shared by the creator and agency views. */
function searchUi({
  search,
  applied,
  filters,
  urlKind,
  view,
  mode,
}: {
  search: ActiveSearch | null;
  applied: ReadonlySet<SearchKey>;
  filters: ExploreFilters;
  urlKind: TalentKind;
  view: ExploreView;
  mode: SearchMode | null;
}) {
  const clearView = filters.kind === urlKind ? view : defaultView(urlKind);
  const clearHref = exploreHref({ ...filters, kind: urlKind }, clearView);
  const chips = search ? searchChips(search.filters, applied) : [];
  return (
    <SearchBar
      q={search?.q ?? null}
      hidden={urlKind === "agency" ? { kind: "agency" } : {}}
      chips={chips.map((c) => ({
        ...c,
        href:
          chips.length === 1
            ? clearHref
            : c.key === "kind"
              ? exploreHref(
                  { ...filters, kind: urlKind },
                  clearView,
                  null,
                  toExploreSearch(search, ["kind"]),
                )
              : exploreHref(
                  filters,
                  view,
                  null,
                  toExploreSearch(search, [c.key]),
                ),
      }))}
      clearHref={clearHref}
      mode={mode}
      parser={search?.parser ?? null}
    />
  );
}

/** Hidden inputs that keep the search when a no-JS filter form is submitted. */
function searchHidden(
  search: ActiveSearch | null,
  overriding: SearchKey,
): Record<string, string> {
  const s = toExploreSearch(search, [overriding]);
  if (!s?.q) return {};
  return { q: s.q, qx: [...s.qx].sort().join(",") };
}

async function ExploreBody({
  searchParams,
}: Pick<PageProps<"/explore">, "searchParams">) {
  const params = await searchParams;
  const formatParam = one(params.format);
  const disciplineParam = one(params.discipline);
  const countryParam = one(params.country)?.toUpperCase() ?? null;
  const urlKind: TalentKind =
    one(params.kind) === "agency" ? "agency" : "creator";

  const viewer = await getViewer();
  const supabase = await createClient();
  const search = await readSearch(
    params,
    viewer ? { supabase, userId: viewer.user.id } : null,
  );
  const sf = search?.filters ?? null;
  // An explicit kind in the URL wins; otherwise "agency" in the search switches views.
  const kind: TalentKind =
    urlKind === "agency" || sf?.kind === "agency" ? "agency" : "creator";

  const servicesParam = (one(params.services) ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is AgencyServiceSlug =>
      (AGENCY_SERVICE_SLUGS as readonly string[]).includes(s),
    );
  const budgetParam = one(params.budget);
  const isAgency = kind === "agency";
  const filters: ExploreFilters = {
    kind,
    discipline:
      !isAgency && isDiscipline(disciplineParam) ? disciplineParam : null,
    country: isCountryCode(countryParam) ? countryParam : null,
    niche: isAgency ? null : one(params.niche),
    style: isAgency ? null : one(params.style),
    format:
      !isAgency && (formatParam === "short" || formatParam === "long")
        ? formatParam
        : null,
    services: isAgency ? [...new Set(servicesParam)] : [],
    budget:
      isAgency && isBudgetCap(budgetParam)
        ? (Number(budgetParam) as ExploreFilters["budget"])
        : null,
  };
  const viewParam = one(params.view);
  const view: ExploreView =
    viewParam === "grid" || viewParam === "feed"
      ? viewParam
      : defaultView(kind);
  const startReelId = one(params.reel);

  const recommended =
    viewer?.profile?.role === "hirer" && !search ? (
      <Suspense fallback={null}>
        <RecommendedTalent
          kind={kind}
          layout="row"
          title="Recommended for you"
        />
      </Suspense>
    ) : null;

  if (isAgency) {
    return (
      <AgencyExplore
        supabase={supabase}
        filters={filters}
        urlKind={urlKind}
        search={search}
        view={view}
        startReelId={startReelId}
        viewerId={viewer?.user.id ?? null}
        recommended={recommended}
      />
    );
  }

  // Search filters apply where the URL doesn't already pick a value (URL choices win).
  const applied = new Set<SearchKey>();
  const eff: ExploreFilters = { ...filters };
  if (sf) {
    if (!filters.discipline && sf.discipline) {
      eff.discipline = sf.discipline;
      applied.add("discipline");
    }
    if (!filters.country && sf.country) {
      eff.country = sf.country;
      applied.add("country");
    }
    if (!filters.niche && sf.niche) {
      eff.niche = sf.niche;
      applied.add("niche");
    }
    if (!filters.style && sf.style) {
      eff.style = sf.style;
      applied.add("style");
    }
    if (!filters.format && sf.format) {
      eff.format = sf.format;
      applied.add("format");
    }
    if (sf.language) applied.add("language");
    if (sf.budgetMaxCents != null) applied.add("budget");
    if (sf.semanticQuery) applied.add("text");
  }

  // Light facet query over live creator reels: which disciplines, countries, niches and styles exist.
  const { data: facetRows } = await supabase
    .from("reels")
    .select(
      "editor_id, discipline, niche, style, format, editor_profiles!inner(kind, profiles!editor_profiles_user_id_fkey(country))",
    )
    .eq("status", "live")
    .eq("editor_profiles.kind", "creator")
    .order("created_at", { ascending: false })
    .limit(1000);

  const facets = (facetRows ?? []).map((r) => ({
    editorId: r.editor_id,
    discipline: r.discipline,
    niche: r.niche,
    style: r.style,
    format: r.format,
    country: r.editor_profiles?.profiles?.country ?? null,
  }));
  const inDiscipline = facets.filter(
    (f) => !eff.discipline || f.discipline === eff.discipline,
  );
  // Countries that have live reels (for the chosen discipline), plus the one picked.
  const countryCodes = uniq([
    ...inDiscipline.map((f) => f.country),
    eff.country,
  ]);
  const countries = countryCodes
    .map((code) => ({ code, name: countryName(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  // Niche/style/format chips come from reels matching the discipline and location,
  // so a niche or style never hides its own siblings.
  const scoped = inDiscipline.filter(
    (f) => !eff.country || f.country === eff.country,
  );
  const nicheOptions = uniq([...scoped.map((f) => f.niche), eff.niche]);
  const styleOptions = uniq([...scoped.map((f) => f.style), eff.style]);
  const formats = new Set(scoped.map((f) => f.format));
  if (eff.format) formats.add(eff.format);
  const countryEditorIds = eff.country
    ? [...new Set(scoped.map((f) => f.editorId))]
    : null;

  // Language and budget from the search narrow the creators first.
  let searchEditorIds: string[] | null = null;
  if (sf && (applied.has("language") || applied.has("budget"))) {
    let eq = supabase
      .from("editor_profiles")
      .select("user_id")
      .eq("kind", "creator");
    if (sf.language)
      eq = eq.overlaps("languages", [sf.language, sf.language.toLowerCase()]);
    if (sf.budgetMaxCents != null)
      eq = eq.or(
        `rate_min_cents.is.null,rate_min_cents.lte.${sf.budgetMaxCents}`,
      );
    const { data } = await eq.limit(2000);
    searchEditorIds = (data ?? []).map((r) => r.user_id);
  }
  const editorIds = intersect(countryEditorIds, searchEditorIds);

  let rows: ReelRow[] = [];
  if (!editorIds || editorIds.length) {
    let query = supabase
      .from("reels")
      .select(CREATOR_REEL_COLUMNS)
      .eq("status", "live")
      .eq("editor_profiles.kind", "creator");
    if (eff.discipline) query = query.eq("discipline", eff.discipline);
    if (eff.niche)
      query = applied.has("niche")
        ? query.ilike("niche", likeLiteral(eff.niche))
        : query.eq("niche", eff.niche);
    if (eff.style)
      query = applied.has("style")
        ? query.ilike("style", likeLiteral(eff.style))
        : query.eq("style", eff.style);
    if (eff.format) query = query.eq("format", eff.format);
    if (editorIds) query = query.in("editor_id", editorIds);
    const { data } = await query
      .order("created_at", { ascending: false })
      .limit(search ? 200 : 50);
    rows = (data ?? []).map(({ editor_profiles: _ep, ...r }) => {
      void _ep;
      return r;
    });
  }

  // Ranking for a search: by meaning when signed in, else by keywords.
  let mode: SearchMode | null = null;
  if (sf) {
    const text = sf.semanticQuery;
    const scores =
      text && viewer ? await semanticScores(supabase, text, "creator") : null;
    if (!text) mode = { kind: "keyword", why: "no_text" };
    else if (scores) {
      mode = { kind: "smart" };
      rows = byScore(rows, (r) => scores.get(r.editor_id));
    } else {
      mode = { kind: "keyword", why: viewer ? "unavailable" : "signed_out" };
      rows = await keywordRankReels(supabase, rows, text);
    }
  }
  rows = rows.slice(0, 50);

  const { items } = await loadItems(supabase, rows, viewer?.user.id ?? null);
  const hasTagFilters = !!(eff.niche || eff.style || eff.format);
  const hasFilters = !!(
    hasTagFilters ||
    eff.discipline ||
    eff.country ||
    applied.size
  );
  const startIndex = startIndexOf(items, startReelId);

  const keep = toExploreSearch(search);
  // A URL built from the URL's own filters plus `patch`; any search filter the patch
  // replaces is added to `qx` so the explicit choice wins.
  const hrefWith = (patch: Partial<ExploreFilters>, v: ExploreView = view) =>
    exploreHref(
      { ...filters, ...patch },
      v,
      null,
      toExploreSearch(
        search,
        Object.keys(patch).filter(
          (k): k is SearchKey => isSearchKey(k) && applied.has(k),
        ),
      ),
    );

  // Switching discipline clears niche/style: their options depend on it.
  const withDiscipline = (discipline: DisciplineSlug | null) =>
    hrefWith({ discipline, niche: null, style: null });
  const locationHrefs: Record<string, string> = {
    "": hrefWith({ country: null }),
  };
  for (const c of countries) {
    locationHrefs[c.code] = hrefWith({ country: c.code as CountryCode });
  }
  const hiddenParams: Record<string, string> = searchHidden(search, "country");
  for (const key of ["discipline", "niche", "style", "format"] as const) {
    const v = filters[key];
    if (v) hiddenParams[key] = v;
  }
  if (view !== "feed") hiddenParams.view = view;

  const showTagRow =
    formats.size > 0 || nicheOptions.length > 0 || styleOptions.length > 0;

  return (
    <>
      {searchUi({ search, applied, filters, urlKind, view, mode })}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <KindToggle kind="creator" country={filters.country} search={search} />
        <nav
          aria-label="Filter by discipline"
          className="flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none]"
        >
          <Chip
            href={withDiscipline(null)}
            selected={!eff.discipline}
            label="All creators"
          />
          {DISCIPLINES.map((d) => (
            <Chip
              key={d.slug}
              href={withDiscipline(d.slug)}
              selected={eff.discipline === d.slug}
              label={d.plural}
            />
          ))}
        </nav>
        <LocationFilter
          value={eff.country}
          options={countries}
          hrefs={locationHrefs}
          hidden={hiddenParams}
        />
        <ViewToggle filters={filters} view={view} search={keep} />
      </div>

      {showTagRow && (
        <nav
          aria-label="Filter reels"
          className="flex gap-2 overflow-x-auto border-b border-border px-4 py-2 [scrollbar-width:none]"
        >
          <Chip
            href={hrefWith({ niche: null, style: null, format: null })}
            selected={!hasTagFilters}
            label="All"
          />
          {[...formats].sort().map((f) => (
            <Chip
              key={`format-${f}`}
              href={hrefWith({ format: eff.format === f ? null : f })}
              selected={eff.format === f}
              label={f === "short" ? "Short form" : "Long form"}
            />
          ))}
          {nicheOptions.map((n) => (
            <Chip
              key={`niche-${n}`}
              href={hrefWith({ niche: eff.niche === n ? null : n })}
              selected={eff.niche === n}
              label={n}
            />
          ))}
          {styleOptions.map((s) => (
            <Chip
              key={`style-${s}`}
              href={hrefWith({ style: eff.style === s ? null : s })}
              selected={eff.style === s}
              label={s}
            />
          ))}
        </nav>
      )}

      {recommended}

      {items.length === 0 ? (
        <EmptyState
          filters={eff}
          hasFilters={hasFilters}
          searching={!!search}
        />
      ) : view === "grid" ? (
        <ExploreGrid items={items} filters={filters} search={keep} />
      ) : (
        <ExploreFeed
          // Restart the feed when filters or the search change.
          key={exploreHref(filters, "feed", null, keep)}
          items={items}
          startIndex={startIndex}
          signedIn={!!viewer}
          viewerId={viewer?.user.id ?? null}
        />
      )}
    </>
  );
}

/** Keyword search (signed out): keeps reels whose text or owner's profile mention a keyword. */
async function keywordRankReels(
  supabase: Client,
  rows: ReelRow[],
  text: string,
): Promise<ReelRow[]> {
  const keywords = searchKeywords(text);
  if (!keywords.length || !rows.length) return rows;
  const ids = [...new Set(rows.map((r) => r.editor_id))];
  const { data } = await supabase
    .from("editor_profiles")
    .select("user_id, headline, niches, styles, tools, primary_discipline")
    .in("user_id", ids);
  const profileText = new Map(
    (data ?? []).map((p) => [
      p.user_id,
      [
        p.headline,
        discipline(p.primary_discipline)?.label,
        ...p.niches,
        ...p.styles,
        ...p.tools,
      ]
        .filter(Boolean)
        .join(" "),
    ]),
  );
  const scored = rows.map((r) => ({
    r,
    s: keywordScore(
      keywords,
      [
        r.title,
        r.niche,
        r.style,
        discipline(r.discipline)?.label,
        profileText.get(r.editor_id),
      ]
        .filter(Boolean)
        .join(" "),
    ),
  }));
  return byScore(
    scored.filter((x) => x.s > 0),
    (x) => x.s,
  ).map((x) => x.r);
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
  search,
}: {
  filters: ExploreFilters;
  view: ExploreView;
  search: ExploreSearch | null;
}) {
  const agency = filters.kind === "agency";
  const base =
    "flex h-11 w-11 items-center justify-center rounded-pill transition-colors";
  return (
    <div
      role="group"
      aria-label="Layout"
      className="flex shrink-0 rounded-pill border border-border p-0.5"
    >
      <Link
        href={exploreHref(filters, "feed", null, search)}
        scroll={false}
        aria-label={agency ? "Agency reels" : "Feed view"}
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
        href={exploreHref(filters, "grid", null, search)}
        scroll={false}
        aria-label={agency ? "Agency cards" : "Grid view"}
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
  searching,
}: {
  filters: ExploreFilters;
  hasFilters: boolean;
  searching: boolean;
}) {
  const who =
    discipline(filters.discipline)?.plural.toLowerCase() ?? "creators";
  const where = countryName(filters.country);
  const title = searching
    ? "No reels match this search"
    : !hasFilters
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
        {searching
          ? "Remove a chip above or try different words."
          : hasFilters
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
          {searching ? "Clear search" : "Clear filters"}
        </Link>
      )}
    </div>
  );
}

function KindToggle({
  kind,
  country,
  search,
}: {
  kind: TalentKind;
  country: CountryCode | null;
  /** kept when switching; the switch overrides a kind read from the search */
  search: ActiveSearch | null;
}) {
  const options: { value: TalentKind; label: string }[] = [
    { value: "creator", label: "Creators" },
    { value: "agency", label: "Agencies" },
  ];
  return (
    <nav
      aria-label="Kind of talent"
      className="flex shrink-0 rounded-pill border border-border p-0.5"
    >
      {options.map((o) => (
        <Link
          key={o.value}
          href={exploreHref(
            { ...emptyFilters(o.value), country },
            defaultView(o.value),
            null,
            toExploreSearch(search, o.value === kind ? [] : ["kind"]),
          )}
          scroll={false}
          aria-current={kind === o.value ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-pill px-4 text-sm font-bold transition-colors ${
            kind === o.value
              ? "bg-accent text-on-accent"
              : "text-text-muted hover:text-text"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

const MAX_AGENCIES = 200;

async function AgencyExplore({
  supabase,
  filters,
  urlKind,
  search,
  view,
  startReelId,
  viewerId,
  recommended,
}: {
  supabase: Client;
  filters: ExploreFilters;
  urlKind: TalentKind;
  search: ActiveSearch | null;
  view: ExploreView;
  startReelId: string | null;
  viewerId: string | null;
  recommended: React.ReactNode;
}) {
  const sf = search?.filters ?? null;
  // Search filters that apply to agencies, where the URL doesn't already pick a value.
  const applied = new Set<SearchKey>();
  if (sf) {
    if (urlKind !== "agency" && sf.kind === "agency") applied.add("kind");
    if (sf.discipline) applied.add("discipline");
    if (sf.niche) applied.add("niche");
    if (sf.language) applied.add("language");
    if (!filters.country && sf.country) applied.add("country");
    if (!filters.budget && sf.budgetMaxCents != null) applied.add("budget");
    if (sf.semanticQuery) applied.add("text");
  }
  const country =
    filters.country ?? (applied.has("country") ? sf!.country : null);
  const budgetCents = filters.budget
    ? filters.budget * 100
    : applied.has("budget")
      ? sf!.budgetMaxCents
      : null;

  let query = supabase
    .from("editor_profiles")
    .select(
      "user_id, handle, headline, services, niches, team_size, budget_min_cents, budget_max_cents, other_countries, primary_discipline, profiles!editor_profiles_user_id_fkey(name, avatar_url, country, city, timezone)",
    )
    .eq("kind", "agency");
  if (filters.services.length) {
    query = query.contains("services", filters.services);
  }
  if (budgetCents != null) {
    // Agencies whose typical project starts within the hirer's budget (or who don't say).
    query = query.or(
      `budget_min_cents.is.null,budget_min_cents.lte.${budgetCents}`,
    );
  }
  if (sf && applied.has("discipline") && sf.discipline) {
    query = query.or(
      `primary_discipline.eq.${sf.discipline},secondary_disciplines.cs.{${sf.discipline}}`,
    );
  }
  if (sf && applied.has("niche") && sf.niche) {
    query = query.overlaps("niches", [sf.niche, sf.niche.toLowerCase()]);
  }
  if (sf && applied.has("language") && sf.language) {
    query = query.overlaps("languages", [
      sf.language,
      sf.language.toLowerCase(),
    ]);
  }
  const { data: agencyRows } = await query
    .order("updated_at", { ascending: false })
    .limit(MAX_AGENCIES);

  const all = agencyRows ?? [];
  // Location: HQ country or any country the agency also works from.
  const countriesOf = (a: (typeof all)[number]) =>
    [a.profiles?.country, ...a.other_countries].filter((c): c is string => !!c);
  const countries = uniq([...all.flatMap(countriesOf), country])
    .map((code) => ({ code, name: countryName(code) ?? code }))
    .sort((a, b) => a.name.localeCompare(b.name));
  let agencies = country
    ? all.filter((a) => countriesOf(a).includes(country))
    : all;

  // Ranking for a search: by meaning when signed in, else by keywords.
  let mode: SearchMode | null = null;
  if (sf) {
    const text = sf.semanticQuery;
    const scores =
      text && viewerId ? await semanticScores(supabase, text, "agency") : null;
    if (!text) mode = { kind: "keyword", why: "no_text" };
    else if (scores) {
      mode = { kind: "smart" };
      agencies = byScore(agencies, (a) => scores.get(a.user_id));
    } else {
      mode = { kind: "keyword", why: viewerId ? "unavailable" : "signed_out" };
      const keywords = searchKeywords(text);
      if (keywords.length) {
        const scored = agencies.map((a) => ({
          a,
          s: keywordScore(
            keywords,
            [
              a.headline,
              a.profiles?.name,
              discipline(a.primary_discipline)?.label,
              ...a.niches,
              ...a.services.map(serviceLabel),
            ]
              .filter(Boolean)
              .join(" "),
          ),
        }));
        agencies = byScore(
          scored.filter((x) => x.s > 0),
          (x) => x.s,
        ).map((x) => x.a);
      }
    }
  }
  const ids = agencies.map((a) => a.user_id);
  const rank = new Map(ids.map((id, i) => [id, i]));

  const [{ data: reelRows }, { data: saveRows }] = await Promise.all([
    ids.length
      ? supabase
          .from("reels")
          .select(REEL_COLUMNS)
          .eq("status", "live")
          .in("editor_id", ids)
          .order("created_at", { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [] as ReelRow[] }),
    viewerId && ids.length
      ? supabase
          .from("saves")
          .select("editor_id")
          .eq("user_id", viewerId)
          .in("editor_id", ids)
      : Promise.resolve({ data: [] as { editor_id: string }[] }),
  ]);

  const reelCounts = new Map<string, number>();
  for (const r of reelRows ?? []) {
    reelCounts.set(r.editor_id, (reelCounts.get(r.editor_id) ?? 0) + 1);
  }
  const savedIds = new Set((saveRows ?? []).map((s) => s.editor_id));
  const now = new Date();
  const cards: AgencyCard[] = agencies.map((a) => ({
    userId: a.user_id,
    handle: a.handle,
    name: a.profiles?.name ?? `@${a.handle}`,
    headline: a.headline,
    avatarUrl: a.profiles?.avatar_url ?? null,
    services: a.services,
    teamSize: a.team_size,
    budgetMinCents: a.budget_min_cents,
    budgetMaxCents: a.budget_max_cents,
    country: a.profiles?.country ?? null,
    location: a.profiles ? formatLocation(a.profiles, now) : null,
    timezone: a.profiles?.timezone ?? null,
    primaryDiscipline: a.primary_discipline,
    reelCount: reelCounts.get(a.user_id) ?? 0,
    saved: savedIds.has(a.user_id),
  }));

  // With a search, reels follow the agencies' ranking (newest first within an agency).
  const feedRows = sf
    ? byScore(reelRows ?? [], (r) => -(rank.get(r.editor_id) ?? ids.length))
    : (reelRows ?? []);
  const items =
    view === "feed"
      ? (await loadItems(supabase, feedRows.slice(0, 50), viewerId)).items
      : [];

  const hasFilters = !!(
    filters.services.length ||
    budgetCents != null ||
    country ||
    applied.size
  );
  const keep = toExploreSearch(search);
  const hrefWith = (patch: Partial<ExploreFilters>) =>
    exploreHref(
      { ...filters, ...patch },
      view,
      null,
      toExploreSearch(
        search,
        Object.keys(patch).filter(
          (k): k is SearchKey => isSearchKey(k) && applied.has(k),
        ),
      ),
    );
  const toggleService = (slug: AgencyServiceSlug) =>
    hrefWith({
      services: filters.services.includes(slug)
        ? filters.services.filter((s) => s !== slug)
        : [...filters.services, slug],
    });

  const baseHidden: Record<string, string> = { kind: "agency" };
  if (filters.services.length) {
    baseHidden.services = [...filters.services].sort().join(",");
  }
  if (view !== defaultView("agency")) baseHidden.view = view;

  const locationHrefs: Record<string, string> = {
    "": hrefWith({ country: null }),
  };
  for (const c of countries) {
    locationHrefs[c.code] = hrefWith({ country: c.code as CountryCode });
  }
  const locationHidden = {
    ...baseHidden,
    ...searchHidden(search, "country"),
  };
  if (filters.budget) locationHidden.budget = String(filters.budget);

  const budgetHrefs: Record<string, string> = {
    "": hrefWith({ budget: null }),
  };
  for (const b of BUDGET_CAPS) {
    budgetHrefs[String(b)] = hrefWith({ budget: b });
  }
  const budgetHidden = { ...baseHidden, ...searchHidden(search, "budget") };
  if (filters.country) budgetHidden.country = filters.country;

  return (
    <>
      {searchUi({ search, applied, filters, urlKind, view, mode })}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2">
        <KindToggle kind="agency" country={filters.country} search={search} />
        <div className="min-w-0 flex-1" />
        <BudgetFilter
          value={filters.budget}
          options={BUDGET_CAPS}
          hrefs={budgetHrefs}
          hidden={budgetHidden}
        />
        <LocationFilter
          value={country}
          options={countries}
          hrefs={locationHrefs}
          hidden={locationHidden}
        />
        <ViewToggle filters={filters} view={view} search={keep} />
      </div>
      <nav
        aria-label="Filter by service"
        className="flex gap-2 overflow-x-auto border-b border-border px-4 py-2 [scrollbar-width:none]"
      >
        <Chip
          href={hrefWith({ services: [] })}
          selected={filters.services.length === 0}
          label="All services"
        />
        {AGENCY_SERVICES.map((svc) => (
          <Chip
            key={svc.slug}
            href={toggleService(svc.slug)}
            selected={filters.services.includes(svc.slug)}
            label={svc.label}
          />
        ))}
      </nav>

      {recommended}

      {cards.length === 0 ? (
        <AgencyEmptyState
          hasFilters={hasFilters}
          searching={!!search}
          where={countryName(country)}
        />
      ) : view === "feed" ? (
        items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <h2 className="font-display text-xl font-bold">
              No agency reels yet
            </h2>
            <p className="max-w-sm text-text-muted">
              These agencies haven&apos;t uploaded reels yet. Their profiles
              show services, team and typical budgets.
            </p>
            <Link
              href={exploreHref(filters, "grid", null, keep)}
              className="mt-2 flex min-h-11 items-center rounded-pill bg-accent px-5 font-bold text-on-accent"
            >
              See agencies
            </Link>
          </div>
        ) : (
          <ExploreFeed
            key={exploreHref(filters, "feed", null, keep)}
            items={items}
            startIndex={startIndexOf(items, startReelId)}
            signedIn={!!viewerId}
            viewerId={viewerId}
          />
        )
      ) : (
        <AgencyGrid
          agencies={cards}
          signedIn={!!viewerId}
          viewerId={viewerId}
        />
      )}
    </>
  );
}

function AgencyEmptyState({
  hasFilters,
  searching,
  where,
}: {
  hasFilters: boolean;
  searching: boolean;
  where: string | null;
}) {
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
        <circle cx="9" cy="8" r="3.5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
        <path d="M15.5 14.2c3.3-.4 6 1.6 6 5" />
      </svg>
      <h2 className="font-display text-xl font-bold">
        {searching
          ? "No agencies match this search"
          : !hasFilters
            ? "No agencies yet"
            : where
              ? `No agencies in ${where} match`
              : "No agencies match these filters"}
      </h2>
      <p className="max-w-sm text-text-muted">
        {searching
          ? "Remove a chip above or try different words."
          : hasFilters
            ? "Try a bigger budget, fewer services or Anywhere."
            : "Full-service agencies are setting up their profiles. Meanwhile, browse individual creators."}
      </p>
      <Link
        href={hasFilters && !searching ? "/explore?kind=agency" : "/explore"}
        className="mt-2 flex min-h-11 items-center rounded-pill bg-accent px-5 font-bold text-on-accent"
      >
        {searching
          ? "Clear search"
          : hasFilters
            ? "Clear filters"
            : "Browse creators"}
      </Link>
    </div>
  );
}
