"use server";

import {
  getPriceGuidance,
  type PriceAudience,
  type PriceGuidance,
  type PriceKind,
} from "@/lib/ai/features/price-guidance";
import { isDiscipline } from "@/lib/disciplines";
import { isCountryCode } from "@/lib/geo";

const AUDIENCES: readonly PriceAudience[] = ["creator", "agency", "hirer"];

/**
 * Price hint for a rate/budget field (PriceHint). Inputs come from the client, so each is
 * validated; unknown values are treated as "any". Numbers come only from price_stats.
 */
export async function getPriceHint(input: {
  audience: PriceAudience;
  discipline: string | null;
  country?: string | null;
  kind: PriceKind;
}): Promise<PriceGuidance | null> {
  const audience = AUDIENCES.includes(input?.audience)
    ? input.audience
    : "creator";
  const kind: PriceKind = input?.kind === "agency" ? "agency" : "creator";
  const discipline = isDiscipline(input?.discipline) ? input.discipline : null;
  const country = input?.country?.toUpperCase() ?? null;
  try {
    return await getPriceGuidance({
      audience,
      kind,
      discipline,
      country: isCountryCode(country) ? country : null,
    });
  } catch (error) {
    console.warn("[ai] price hint failed", error);
    return null;
  }
}
