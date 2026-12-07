import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { HireButton } from "@/components/hire-button";
import { SaveButton } from "@/components/save-button";
import { AgencyBadge, formatBudgetRange } from "@/app/requests/request-ui";
import { serviceLabel } from "@/lib/agencies";
import { countryFlag } from "@/lib/geo";
import type { AgencyCard } from "./types";

const MAX_SERVICES = 5;

/** Agency cards for Explore's Agencies view. */
export function AgencyGrid({
  agencies,
  signedIn,
  viewerId,
}: {
  agencies: AgencyCard[];
  signedIn: boolean;
  viewerId: string | null;
}) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ul className="mx-auto grid w-full max-w-5xl gap-4 p-4 sm:grid-cols-2 lg:grid-cols-3">
        {agencies.map((a) => {
          const isSelf = viewerId === a.userId;
          const budget = formatBudgetRange(a.budgetMinCents, a.budgetMaxCents);
          const extra = a.services.length - MAX_SERVICES;
          return (
            <li
              key={a.userId}
              className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5"
            >
              <div className="flex items-start gap-3">
                <Link
                  href={`/@${a.handle}`}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Avatar
                    name={a.name}
                    fallback={a.handle}
                    url={a.avatarUrl}
                    size={52}
                  />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="truncate font-display text-lg font-bold">
                      {a.name}
                    </span>
                    <AgencyBadge className="self-start" />
                  </span>
                </Link>
                {!isSelf && (
                  <SaveButton
                    key={`${a.userId}-${a.saved}`}
                    editorId={a.userId}
                    initialSaved={a.saved}
                    signedIn={signedIn}
                    variant="pill"
                  />
                )}
              </div>

              {a.headline && (
                <p className="line-clamp-2 text-text-muted">{a.headline}</p>
              )}

              {a.services.length > 0 && (
                <ul aria-label="Services" className="flex flex-wrap gap-1.5">
                  {a.services.slice(0, MAX_SERVICES).map((s) => (
                    <li
                      key={s}
                      className="rounded-pill border border-border px-2.5 py-1 text-xs font-semibold"
                    >
                      {serviceLabel(s)}
                    </li>
                  ))}
                  {extra > 0 && (
                    <li className="rounded-pill px-2 py-1 text-xs font-semibold text-text-muted">
                      +{extra} more
                    </li>
                  )}
                </ul>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                {budget && (
                  <div className="flex flex-col">
                    <dt className="text-xs text-text-muted">Typical project</dt>
                    <dd className="font-semibold">{budget}</dd>
                  </div>
                )}
                {a.teamSize && (
                  <div className="flex flex-col">
                    <dt className="text-xs text-text-muted">Team</dt>
                    <dd className="font-semibold">{a.teamSize} people</dd>
                  </div>
                )}
                {a.location && (
                  <div className="col-span-2 flex min-w-0 flex-col">
                    <dt className="text-xs text-text-muted">HQ</dt>
                    <dd className="truncate font-semibold">
                      {a.country && (
                        <span aria-hidden="true">
                          {countryFlag(a.country)}{" "}
                        </span>
                      )}
                      {a.location}
                    </dd>
                  </div>
                )}
                <div className="flex flex-col">
                  <dt className="text-xs text-text-muted">Reels</dt>
                  <dd className="font-semibold">{a.reelCount}</dd>
                </div>
              </dl>

              <div className="mt-auto flex gap-3">
                <Link
                  href={`/@${a.handle}`}
                  className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border px-4 font-semibold hover:border-text-muted"
                >
                  View agency
                </Link>
                {!isSelf && (
                  <HireButton
                    editor={{
                      userId: a.userId,
                      handle: a.handle,
                      name: a.name,
                      rateMinCents: a.budgetMinCents,
                      primaryDiscipline: a.primaryDiscipline,
                      timezone: a.timezone,
                      kind: "agency",
                      budgetMaxCents: a.budgetMaxCents,
                    }}
                    signedIn={signedIn}
                    className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-accent px-4 font-bold text-on-accent hover:brightness-110"
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
