import type { TalentKind } from "@/lib/agencies";
import type { ExploreFilters } from "./types";

/** feed = full-screen reels; grid = reel thumbnails (creators) or agency cards (agencies). */
export type ExploreView = "feed" | "grid";

/** Creators open on the reel feed; agencies open on their cards. */
export const defaultView = (kind: TalentKind): ExploreView =>
  kind === "agency" ? "grid" : "feed";

/** /explore URL for a set of filters, view and (optionally) the reel to start the feed at. */
export function exploreHref(
  filters: ExploreFilters,
  view: ExploreView,
  reelId?: string | null,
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
