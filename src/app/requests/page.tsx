import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { requireViewer } from "@/lib/auth";
import { disciplineLabel } from "@/lib/disciplines";
import { formatUsd } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { WithdrawButton } from "./request-buttons";
import { Fact, formatDate, StatusBadge } from "./request-ui";

export const metadata: Metadata = { title: "My hire requests" };

export default function RequestsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Hire requests
      </h1>
      <p className="mt-2 text-text-muted">
        Requests you&apos;ve sent to creators and where they stand.
      </p>
      <Suspense
        fallback={
          <ul className="mt-8 flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="h-36 rounded-lg bg-surface" />
            ))}
          </ul>
        }
      >
        <SentRequests />
      </Suspense>
    </main>
  );
}

async function SentRequests() {
  const viewer = await requireViewer("/requests");
  const supabase = await createClient();
  const { data: requests } = await supabase
    .from("hire_requests")
    .select(
      "id, discipline, package, budget_cents, deadline, message, footage_url, status, created_at, editor_profiles(handle, profiles!editor_profiles_user_id_fkey(name, avatar_url))",
    )
    .eq("hirer_id", viewer.user.id)
    .order("created_at", { ascending: false });

  if (!requests?.length) {
    return (
      <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border p-10 text-center">
        <h2 className="font-display text-lg font-bold">No requests yet</h2>
        <p className="max-w-sm text-text-muted">
          Find a creator whose reels fit your project and tap Hire.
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

  return (
    <ul className="mt-8 flex flex-col gap-3">
      {requests.map((r) => {
        const ed = r.editor_profiles;
        const name = ed?.profiles?.name ?? (ed ? `@${ed.handle}` : "Creator");
        const budget = formatUsd(r.budget_cents);
        const deadline = formatDate(r.deadline);
        const discipline = disciplineLabel(r.discipline);
        return (
          <li
            key={r.id}
            className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5"
          >
            <div className="flex items-start justify-between gap-3">
              {ed ? (
                <Link
                  href={`/@${ed.handle}`}
                  className="flex min-h-11 min-w-0 items-center gap-3"
                >
                  <Avatar
                    name={ed.profiles?.name ?? null}
                    fallback={ed.handle}
                    url={ed.profiles?.avatar_url}
                    size={40}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{name}</span>
                    <span className="text-sm text-text-muted">
                      Sent {formatDate(r.created_at)}
                    </span>
                  </span>
                </Link>
              ) : (
                <span className="font-semibold">{name}</span>
              )}
              <StatusBadge status={r.status} />
            </div>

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
            <p className="line-clamp-3 whitespace-pre-line text-text-muted">
              {r.message}
            </p>

            {(budget || deadline) && (
              <dl className="flex flex-wrap gap-6">
                {budget && <Fact label="Budget" value={budget} />}
                {deadline && <Fact label="Deadline" value={deadline} />}
              </dl>
            )}

            {r.status === "new" && <WithdrawButton requestId={r.id} />}
          </li>
        );
      })}
    </ul>
  );
}
