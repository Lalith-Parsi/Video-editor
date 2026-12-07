import type { AgencyServiceSlug, TalentKind } from "@/lib/agencies";
import type { DisciplineSlug } from "@/lib/disciplines";
import type { CountryCode } from "@/lib/geo";
import type { PlayerReel } from "@/lib/reels";

/** The creator (or agency) shown alongside a reel. Plain data so it can cross to client components. */
export type ExploreEditor = {
  userId: string;
  kind: TalentKind;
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

/** Max project budget filter for agencies, in whole USD. */
export const BUDGET_CAPS = [1_000, 5_000, 15_000, 50_000] as const;
export type BudgetCap = (typeof BUDGET_CAPS)[number];

export function isBudgetCap(v: unknown): v is BudgetCap {
  return BUDGET_CAPS.includes(Number(v) as BudgetCap);
}

export type ExploreFilters = {
  kind: TalentKind;
  discipline: DisciplineSlug | null;
  country: CountryCode | null;
  niche: string | null;
  style: string | null;
  format: "short" | "long" | null;
  /** agencies only: services the agency must offer (all of them) */
  services: AgencyServiceSlug[];
  /** agencies only: their typical minimum fits within this budget (USD) */
  budget: BudgetCap | null;
};

/** An agency card on Explore's Agencies view. */
export type AgencyCard = {
  userId: string;
  handle: string;
  name: string;
  headline: string | null;
  avatarUrl: string | null;
  services: string[];
  teamSize: string | null;
  budgetMinCents: number | null;
  budgetMaxCents: number | null;
  country: string | null;
  location: string | null;
  timezone: string | null;
  primaryDiscipline: string | null;
  reelCount: number;
  saved: boolean;
};
