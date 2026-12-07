import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { HireButton } from "@/components/hire-button";
import { AgencyBadge, formatBudgetRange } from "@/app/requests/request-ui";
import { serviceLabel } from "@/lib/agencies";
import { requireViewer } from "@/lib/auth";
import { disciplineLabel } from "@/lib/disciplines";
import { formatTurnaround, formatUsd } from "@/lib/format";
import { countryFlag, formatLocation } from "@/lib/geo";
import { createClient } from "@/lib/supabase/server";
import { availabilityLabel } from "@/lib/validation/editor";
import { RemoveSavedButton } from "./remove-saved-button";

export const metadata: Metadata = { title: "Saved talent" };

export default function SavedPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Saved talent
      </h1>
      <p className="mt-2 text-text-muted">
        Your shortlist of creators and agencies. Compare rates, budgets and
        turnaround, then send a request.
      </p>
      <Suspense
        fallback={
          <ul className="mt-8 flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="h-28 rounded-lg bg-surface" />
            ))}
          </ul>
        }
      >
        <SavedList />
      </Suspense>
    </main>
  );
}

async function SavedList() {
  const viewer = await requireViewer("/saved");
  const supabase = await createClient();
  const { data: saves } = await supabase
    .from("saves")
    .select(
      "editor_id, created_at, editor_profiles(user_id, kind, handle, headline, rate_min_cents, budget_min_cents, budget_max_cents, services, team_size, turnaround_days, availability, primary_discipline, profiles!editor_profiles_user_id_fkey(name, avatar_url, country, city, timezone))",
    )
    .eq("user_id", viewer.user.id)
    .order("created_at", { ascending: false });

  const editors = (saves ?? []).flatMap((s) =>
    s.editor_profiles ? [s.editor_profiles] : [],
  );

  if (editors.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="text-text-muted"
          aria-hidden="true"
        >
          <path d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.5 3.4 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z" />
        </svg>
        <h2 className="font-display text-lg font-bold">Nothing saved yet</h2>
        <p className="max-w-sm text-text-muted">
          Tap the heart on a reel or an agency to keep them on your shortlist.
        </p>
        <Link
          href="/explore"
          className="mt-2 flex min-h-11 items-center rounded-pill bg-accent px-5 font-bold text-on-accent"
        >
          Explore reels
        </Link>
      </div>
    );
  }

  const now = new Date();
  return (
    <ul className="mt-8 flex flex-col gap-3">
      {editors.map((e) => {
        const name = e.profiles?.name ?? `@${e.handle}`;
        const isAgency = e.kind === "agency";
        const rate = formatUsd(e.rate_min_cents);
        const budget = formatBudgetRange(
          e.budget_min_cents,
          e.budget_max_cents,
        );
        const turnaround = formatTurnaround(e.turnaround_days);
        const availability = availabilityLabel(e.availability);
        const discipline = isAgency
          ? e.services.slice(0, 3).map(serviceLabel).join(", ") || null
          : disciplineLabel(e.primary_discipline);
        const location = e.profiles ? formatLocation(e.profiles, now) : null;
        const facts = (
          isAgency
            ? [
                budget && `Typical project ${budget}`,
                e.team_size && `Team of ${e.team_size}`,
                availability,
              ]
            : [
                rate && `From ${rate}`,
                turnaround && `${turnaround} turnaround`,
                availability,
              ]
        ).filter(Boolean);
        return (
          <li
            key={e.user_id}
            className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center"
          >
            <Link
              href={`/@${e.handle}`}
              className="flex min-w-0 flex-1 items-center gap-4"
            >
              <Avatar
                name={e.profiles?.name ?? null}
                fallback={e.handle}
                url={e.profiles?.avatar_url}
                size={56}
              />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-semibold">{name}</span>
                  {isAgency && <AgencyBadge />}
                </span>
                {(discipline || location) && (
                  <span className="truncate text-sm text-text-muted">
                    {discipline}
                    {discipline && location && " · "}
                    {location && e.profiles?.country && (
                      <span aria-hidden="true">
                        {countryFlag(e.profiles.country)}{" "}
                      </span>
                    )}
                    {location}
                  </span>
                )}
                {e.headline && (
                  <span className="truncate text-sm text-text-muted">
                    {e.headline}
                  </span>
                )}
                {facts.length > 0 && (
                  <span className="text-sm text-text-muted">
                    {facts.join(" · ")}
                  </span>
                )}
              </span>
            </Link>
            <div className="flex items-center gap-2">
              <RemoveSavedButton editorId={e.user_id} name={name} />
              <HireButton
                editor={{
                  userId: e.user_id,
                  handle: e.handle,
                  name,
                  rateMinCents: isAgency
                    ? e.budget_min_cents
                    : e.rate_min_cents,
                  primaryDiscipline: e.primary_discipline,
                  timezone: e.profiles?.timezone ?? null,
                  kind: isAgency ? "agency" : "creator",
                  budgetMaxCents: e.budget_max_cents,
                }}
                signedIn
                isSelf={e.user_id === viewer.user.id}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
