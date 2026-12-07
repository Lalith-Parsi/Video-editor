import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { ReplyComposer } from "@/app/requests/reply-composer";
import {
  AgencyProject,
  Fact,
  formatBudgetRange,
  formatDate,
  ReplyNote,
  StatusBadge,
} from "@/app/requests/request-ui";
import { claudeAvailable } from "@/lib/ai/claude";
import { requireViewer } from "@/lib/auth";
import { disciplineLabel } from "@/lib/disciplines";
import { formatUsd } from "@/lib/format";
import { countryFlag, formatLocation } from "@/lib/geo";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inbox" };

export default function StudioRequestsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight">Inbox</h1>
      <p className="mt-2 text-text-muted">
        Hire requests from people who watched your reels.
      </p>
      <Suspense
        fallback={
          <ul className="mt-8 flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="h-44 rounded-lg bg-surface" />
            ))}
          </ul>
        }
      >
        <Inbox />
      </Suspense>
    </main>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

async function Inbox() {
  const viewer = await requireViewer("/studio/requests");
  const role = viewer.profile?.role;
  if (role !== "editor" && role !== "agency") redirect("/onboarding/role");
  if (!viewer.editorHandle) {
    redirect(role === "agency" ? "/onboarding/agency" : "/onboarding/editor");
  }

  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("hire_requests")
    .select(
      "id, discipline, package, budget_cents, budget_max_cents, deadline, message, footage_url, status, created_at, target_kind, project_scope, services_needed, timeline, reply, replied_at, hirer:profiles!hire_requests_hirer_id_fkey(name, avatar_url, company, city, country, timezone)",
    )
    .eq("editor_id", viewer.user.id)
    .order("created_at", { ascending: false });

  if (!requests?.length) {
    return (
      <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
        <h2 className="font-display text-lg font-bold">No requests yet</h2>
        <p className="max-w-sm text-text-muted">
          When someone hires you from your reels, their brief shows up here.
          Fresh reels get you discovered.
        </p>
      </div>
    );
  }

  const open = requests.filter((r) => r.status === "new").length;
  const now = new Date();
  const aiEnabled = claudeAvailable();
  const myFirstName =
    viewer.profile?.name?.trim().split(" ")[0] || `@${viewer.editorHandle}`;

  return (
    <>
      <p className="mt-6 text-sm text-text-muted" role="status">
        {open === 0
          ? "You're all caught up."
          : `${open} new ${open === 1 ? "request" : "requests"} waiting for an answer.`}
      </p>
      <ul className="mt-4 flex flex-col gap-3">
        {requests.map((r) => {
          const hirerName =
            [r.hirer?.name?.trim(), r.hirer?.company?.trim()]
              .filter(Boolean)
              .join(" · ") || "A Ritmo.ai hirer";
          const location = r.hirer ? formatLocation(r.hirer, now) : null;
          const isAgency = r.target_kind === "agency";
          const discipline = isAgency ? null : disciplineLabel(r.discipline);
          const budget = isAgency
            ? formatBudgetRange(r.budget_cents, r.budget_max_cents)
            : formatUsd(r.budget_cents);
          const deadline = formatDate(r.deadline);
          return (
            <li
              key={r.id}
              className={`flex flex-col gap-4 rounded-lg border bg-surface p-5 ${
                r.status === "new" ? "border-accent/40" : "border-border"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar
                    name={r.hirer?.name ?? null}
                    fallback="Hirer"
                    url={r.hirer?.avatar_url}
                    size={40}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{hirerName}</span>
                    {location && (
                      <span className="truncate text-sm text-text-muted">
                        {r.hirer?.country && (
                          <span aria-hidden="true">
                            {countryFlag(r.hirer.country)}{" "}
                          </span>
                        )}
                        {location}
                      </span>
                    )}
                    <span className="text-sm text-text-muted">
                      Received {formatDate(r.created_at)}
                    </span>
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <StatusBadge status={r.status} />
                  {isAgency && (
                    <span className="text-xs font-semibold text-text-muted">
                      Agency project
                    </span>
                  )}
                </div>
              </div>

              {isAgency && (
                <AgencyProject
                  scope={r.project_scope}
                  services={r.services_needed}
                  clampScope={false}
                />
              )}
              {(discipline || r.package) && (
                <div className="flex flex-col gap-1">
                  {discipline && (
                    <p className="text-sm text-text-muted">
                      Looking for:{" "}
                      <span className="font-semibold text-text">
                        {discipline}
                      </span>
                    </p>
                  )}
                  {r.package && <p className="font-semibold">{r.package}</p>}
                </div>
              )}
              <p className="whitespace-pre-line">{r.message}</p>

              {(budget || deadline || r.timeline || r.footage_url) && (
                <dl className="flex flex-wrap gap-6">
                  {budget && <Fact label="Budget" value={budget} />}
                  {deadline && <Fact label="Deadline" value={deadline} />}
                  {r.timeline && <Fact label="Timeline" value={r.timeline} />}
                  {r.footage_url && (
                    <div className="flex min-w-0 flex-col">
                      <dt className="text-xs text-text-muted">
                        {isAgency ? "Links" : "Footage"}
                      </dt>
                      <dd className="min-w-0">
                        <a
                          href={r.footage_url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex min-h-11 items-center font-semibold text-accent underline-offset-4 hover:underline"
                        >
                          <span className="truncate">
                            {hostOf(r.footage_url)}
                          </span>
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {r.reply && (
                <ReplyNote
                  label="Your reply"
                  reply={r.reply}
                  repliedAt={r.replied_at}
                />
              )}
              <ReplyComposer
                requestId={r.id}
                status={r.status}
                aiEnabled={aiEnabled}
                existingReply={r.reply}
                context={{
                  hirerFirstName: r.hirer?.name?.trim().split(" ")[0] || null,
                  projectTitle:
                    (isAgency
                      ? r.project_scope?.split("\n")[0]?.slice(0, 80)
                      : r.package) || null,
                  myFirstName: isAgency
                    ? viewer.profile?.name?.trim() || myFirstName
                    : myFirstName,
                  isAgency,
                  hasBudget:
                    r.budget_cents != null || r.budget_max_cents != null,
                  hasDeadline: !!(r.deadline || r.timeline),
                  hasFootage: !!r.footage_url,
                }}
              />
            </li>
          );
        })}
      </ul>
    </>
  );
}
