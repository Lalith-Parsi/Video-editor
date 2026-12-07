// Async server component: render it inside <Suspense>.
import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { serviceLabel, type TalentKind } from "@/lib/agencies";
import { recommendTalent, type TalentMatch } from "@/lib/ai/match";
import { getViewer } from "@/lib/auth";
import { disciplineLabel } from "@/lib/disciplines";
import { formatUsd } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  PinIcon,
  ReasonSourceCaption,
  SectionHeading,
  SparkIcon,
  formatBudgetRange,
  itemLayoutClass,
  listLayoutClass,
} from "./match-ui";

export type RecommendedTalentProps = {
  /** limit results to creators or agencies; omit for both (labelled) */
  kind?: TalentKind;
  limit?: number;
  title?: string;
  /** "row" = horizontal strip (Explore), "grid" = full page */
  layout?: "row" | "grid";
};

export async function RecommendedTalent({
  kind,
  limit = 6,
  title = "Recommended for you",
  layout = "row",
}: RecommendedTalentProps) {
  const viewer = await getViewer();
  if (!viewer) return null;

  const supabase = await createClient();
  const recs = await recommendTalent(supabase, viewer.user.id, {
    kind: kind ?? null,
    limit,
    viewerTimezone: viewer.profile?.timezone ?? null,
  });

  const headingId = `rec-talent-${kind ?? "all"}-${layout}`;

  if (recs.items.length === 0) {
    if (recs.emptyReason === "no_needs" && viewer.profile?.role === "hirer") {
      return (
        <section aria-labelledby={headingId} className="flex flex-col gap-3">
          <SectionHeading id={headingId} title={title} />
          <NeedsPrompt />
        </section>
      );
    }
    return null;
  }

  // services are only needed for agency cards
  const agencyIds = recs.items
    .filter((i) => i.kind === "agency")
    .map((i) => i.userId);
  const services = new Map<string, string[]>();
  if (agencyIds.length) {
    const { data } = await supabase
      .from("editor_profiles")
      .select("user_id, services")
      .in("user_id", agencyIds);
    for (const row of data ?? []) services.set(row.user_id, row.services);
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <SectionHeading id={headingId} title={title} />
      <ul className={listLayoutClass[layout]}>
        {recs.items.map((m) => (
          <li key={m.userId} className={itemLayoutClass[layout]}>
            <TalentCard match={m} services={services.get(m.userId) ?? []} />
          </li>
        ))}
      </ul>
      <ReasonSourceCaption source={recs.reasonSource} />
    </section>
  );
}

function priceLine(m: TalentMatch): string | null {
  if (m.kind === "agency") {
    const range = formatBudgetRange(m.budgetMinCents, m.budgetMaxCents);
    return range ? `Projects ${range}` : null;
  }
  const from = formatUsd(m.rateMinCents);
  return from ? `From ${from}` : null;
}

function TalentCard({
  match: m,
  services,
}: {
  match: TalentMatch;
  services: string[];
}) {
  const isAgency = m.kind === "agency";
  const what = isAgency
    ? services.slice(0, 3).map(serviceLabel).join(" · ") || m.headline
    : disciplineLabel(m.primaryDiscipline);
  const price = priceLine(m);

  return (
    <Link
      href={`/@${m.handle}`}
      className="flex h-full min-h-44 flex-col gap-3 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex items-start gap-3">
        <Avatar name={m.name} fallback={m.handle} url={m.avatarUrl} size={48} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate font-semibold">{m.name}</p>
            {isAgency && (
              <span className="shrink-0 rounded-pill border border-accent/60 px-2 py-0.5 text-[11px] font-semibold text-accent">
                Agency
              </span>
            )}
          </div>
          {what && <p className="truncate text-sm text-text-muted">{what}</p>}
        </div>
      </div>

      {(m.location || price) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
          {m.location && (
            <span className="flex min-w-0 items-center gap-1">
              <PinIcon />
              <span className="truncate">{m.location}</span>
            </span>
          )}
          {price && <span className="font-semibold text-text">{price}</span>}
        </div>
      )}

      <p className="mt-auto flex gap-1.5 text-sm text-text">
        <span className="mt-0.5 text-accent">
          <SparkIcon />
        </span>
        <span className="line-clamp-3">{m.reason}</span>
      </p>
    </Link>
  );
}

function NeedsPrompt() {
  return (
    <Link
      href="/onboarding/needs"
      className="flex min-h-11 items-center justify-between gap-4 rounded-lg border border-dashed border-border bg-surface p-4 transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-accent"
    >
      <span className="flex items-center gap-3">
        <span className="text-accent">
          <SparkIcon size={20} />
        </span>
        <span className="font-semibold">
          Tell us what you&apos;re hiring for to get matches
        </span>
      </span>
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0 text-text-muted"
      >
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
