"use client";

import { useEffect, useState } from "react";
import { getPriceHint } from "@/app/ai/price-actions";
import type { PriceGuidance } from "@/lib/ai/features/price-guidance-format";

type Props = {
  /** who reads it: a creator setting a rate, an agency setting a budget, or a hirer */
  audience: "creator" | "agency" | "hirer";
  discipline: string | null;
  country?: string | null;
  /** whose prices to look at */
  kind: "creator" | "agency";
};

/**
 * Small price hint under a rate/budget field: "Most 3D artists on Ritmo.ai start between
 * $200 and $450; the middle is $400." Fetched from price_stats whenever the discipline
 * (or country/kind) changes. Renders nothing until a creator discipline is picked.
 */
export function PriceHint({ audience, discipline, country, kind }: Props) {
  const key = JSON.stringify([audience, discipline, country ?? null, kind]);
  const enabled = kind === "agency" || !!discipline;
  const [result, setResult] = useState<{
    key: string;
    guidance: PriceGuidance | null;
  } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    getPriceHint({ audience, discipline, country: country ?? null, kind })
      .then((guidance) => {
        if (!cancelled) setResult({ key, guidance });
      })
      .catch(() => {
        if (!cancelled) setResult({ key, guidance: null });
      });
    return () => {
      cancelled = true;
    };
  }, [key, enabled, audience, discipline, country, kind]);

  if (!enabled) return null;
  const current = result?.key === key ? result.guidance : undefined;
  const loading = current === undefined;
  if (current === null) return null; // failed: stay quiet

  return (
    <p
      className="flex items-start gap-2 text-xs text-text-muted"
      aria-live="polite"
      aria-busy={loading || undefined}
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="mt-px shrink-0"
        aria-hidden="true"
      >
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M14 7h7v7" />
      </svg>
      <span>
        {loading
          ? "Checking prices on Ritmo.ai…"
          : current.enoughData
            ? current.explanation
            : "Not enough data yet to suggest a price."}
      </span>
    </p>
  );
}
