import type { DisciplineSlug } from "@/lib/disciplines";
import type { CountryCode } from "@/lib/geo";
import type { PlayerReel } from "@/lib/reels";

/** The creator shown alongside a reel. Plain data so it can cross to client components. */
export type ExploreEditor = {
  userId: string;
  handle: string;
  name: string;
  headline: string | null;
  avatarUrl: string | null;
  rateMinCents: number | null;
  primaryDiscipline: string | null;
  country: string | null;
  city: string | null;
  timezone: string | null;
  /** "Lisbon, Portugal · GMT+0", computed at request time; null when unknown. */
  location: string | null;
};

export type ExploreItem = {
  reel: PlayerReel;
  editor: ExploreEditor;
  saved: boolean;
};

export type ExploreFilters = {
  discipline: DisciplineSlug | null;
  country: CountryCode | null;
  niche: string | null;
  style: string | null;
  format: "short" | "long" | null;
};
