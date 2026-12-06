import type { ExploreFilters } from "./types";

export type ExploreView = "feed" | "grid";

/** /explore URL for a set of filters, view and (optionally) the reel to start the feed at. */
export function exploreHref(
  filters: ExploreFilters,
  view: ExploreView,
  reelId?: string | null,
): string {
  const params = new URLSearchParams();
  if (filters.discipline) params.set("discipline", filters.discipline);
  if (filters.country) params.set("country", filters.country);
  if (filters.niche) params.set("niche", filters.niche);
  if (filters.style) params.set("style", filters.style);
  if (filters.format) params.set("format", filters.format);
  if (view !== "feed") params.set("view", view);
  if (reelId) params.set("reel", reelId);
  const qs = params.toString();
  return qs ? `/explore?${qs}` : "/explore";
}
