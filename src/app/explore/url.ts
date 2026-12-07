import type { TalentKind } from "@/lib/agencies";
import type { ExploreFilters } from "./types";

/** feed = full-screen reels; grid = reel thumbnails (creators) or agency cards (agencies). */
export type ExploreView = "feed" | "grid";

/** Creators open on the reel feed; agencies open on their cards. */
export const defaultView = (kind: TalentKind): ExploreView =>
  kind === "agency" ? "grid" : "feed";

/**
 * Keys of the smart-search filters (parsed from `q`) the viewer removed or overrode;
 * kept in the URL as `qx=budget,language` so the same `q` stays without them.
 */
export const SEARCH_KEYS = [
  "kind",
  "discipline",
  "niche",
  "style",
  "language",
  "country",
  "budget",
  "format",
  "text",
] as const;
export type SearchKey = (typeof SEARCH_KEYS)[number];

export type ExploreSearch = { q: string | null; qx: readonly SearchKey[] };

export const isSearchKey = (v: unknown): v is SearchKey =>
  (SEARCH_KEYS as readonly unknown[]).includes(v);

/**
 * /explore URL for a set of filters, view, (optionally) the reel to start the feed at, and
 * the smart search (`q`, `qx`) to keep.
 */
export function exploreHref(
  filters: ExploreFilters,
  view: ExploreView,
  reelId?: string | null,
  search?: ExploreSearch | null,
): string {
  const params = new URLSearchParams();
  if (filters.kind === "agency") {
    params.set("kind", "agency");
    if (filters.services.length) {
      params.set("services", [...filters.services].sort().join(","));
    }
    if (filters.budget) params.set("budget", String(filters.budget));
  } else {
    if (filters.discipline) params.set("discipline", filters.discipline);
  }
  if (filters.country) params.set("country", filters.country);
  if (filters.kind !== "agency") {
    if (filters.niche) params.set("niche", filters.niche);
    if (filters.style) params.set("style", filters.style);
    if (filters.format) params.set("format", filters.format);
  }
  if (search?.q) {
    params.set("q", search.q);
    const qx = SEARCH_KEYS.filter((k) => search.qx.includes(k));
    if (qx.length) params.set("qx", qx.join(","));
  }
  if (view !== defaultView(filters.kind)) params.set("view", view);
  if (reelId) params.set("reel", reelId);
  const qs = params.toString();
  return qs ? `/explore?${qs}` : "/explore";
}

/** Filters with nothing picked, for a kind. */
export function emptyFilters(kind: TalentKind): ExploreFilters {
  return {
    kind,
    discipline: null,
    country: null,
    niche: null,
    style: null,
    format: null,
    services: [],
    budget: null,
  };
}
