import type { PlayerReel } from "@/lib/reels";

/** The editor shown alongside a reel. Plain data so it can cross to client components. */
export type ExploreEditor = {
  userId: string;
  handle: string;
  name: string;
  headline: string | null;
  avatarUrl: string | null;
  rateMinCents: number | null;
};

export type ExploreItem = {
  reel: PlayerReel;
  editor: ExploreEditor;
  saved: boolean;
};

export type ExploreFilters = {
  niche: string | null;
  style: string | null;
  format: "short" | "long" | null;
};
