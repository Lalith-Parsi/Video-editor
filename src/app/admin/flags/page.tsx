import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { formatDate } from "@/app/requests/request-ui";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "../guard";
import { FlagButtons } from "./flag-buttons";

export const metadata: Metadata = { title: "Flags" };

const CATEGORY_LABEL: Record<string, string> = {
  spam: "Spam",
  scam: "Scam",
  off_platform_payment: "Off-platform payment",
  abuse: "Abuse",
  duplicate_reel: "Duplicate reel",
  other: "Other",
};
const TYPE_LABEL: Record<string, string> = {
  hire_request: "Hire request",
  profile: "Profile",
  reel: "Reel",
  message: "Message",
};
const label = (map: Record<string, string>, key: string) => map[key] ?? key;

export default function AdminFlagsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Trust &amp; safety flags
      </h1>
      <p className="mt-2 text-text-muted">
        Open flags from the rules, Claude and reel fingerprints, newest first.
        Nothing is removed automatically.
      </p>
      <Suspense
        fallback={
          <ul className="mt-8 flex flex-col gap-3" aria-busy="true">
            {Array.from({ length: 3 }, (_, i) => (
              <li key={i} className="h-40 rounded-lg bg-surface" />
            ))}
          </ul>
        }
      >
        <OpenFlags />
      </Suspense>
    </main>
  );
}

async function OpenFlags() {
  await requireAdmin();
  const supabase = await createClient();

  const { data: flags, error } = await supabase
    .from("ai_flags")
    .select(
      "id, subject_type, subject_id, subject_user_id, category, confidence, source, details, created_at",
    )
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    return (
      <p role="alert" className="mt-8 text-danger">
        Couldn&apos;t load flags: {error.message}
      </p>
    );
  }
  if (!flags.length) {
    return (
      <div className="mt-8 rounded-xl border border-dashed border-border p-10 text-center">
        <h2 className="font-display text-lg font-bold">No open flags</h2>
        <p className="mt-1 text-text-muted">Everything has been reviewed.</p>
      </div>
    );
  }

  const { data: allOpen } = await supabase
    .from("ai_flags")
    .select("category")
    .eq("status", "open")
    .limit(5000);
  const counts = new Map<string, number>();
  for (const f of allOpen ?? [])
    counts.set(f.category, (counts.get(f.category) ?? 0) + 1);

  const requestIds = [
    ...new Set(
      flags
        .filter((f) => f.subject_type === "hire_request")
        .map((f) => f.subject_id),
    ),
  ];
  const userIds = [
    ...new Set(
      flags.map((f) => f.subject_user_id).filter((id): id is string => !!id),
    ),
  ];
  const reelIds = [
    ...new Set(
      flags.filter((f) => f.subject_type === "reel").map((f) => f.subject_id),
    ),
  ];

  const [requestsRes, editorsRes, peopleRes, reelsRes] = await Promise.all([
    requestIds.length
      ? supabase
          .from("hire_requests")
          .select(
            "id, message, project_scope, held_for_review, status, target_kind, editor_profiles(handle)",
          )
          .in("id", requestIds)
      : Promise.resolve({ data: [] }),
    userIds.length
      ? supabase
          .from("editor_profiles")
          .select("user_id, handle")
          .in("user_id", userIds)
      : Promise.resolve({ data: [] }),
    userIds.length
      ? supabase.from("profiles").select("id, name").in("id", userIds)
      : Promise.resolve({ data: [] }),
    reelIds.length
      ? supabase.from("reels").select("id, title").in("id", reelIds)
      : Promise.resolve({ data: [] }),
  ]);
  const requests = new Map((requestsRes.data ?? []).map((r) => [r.id, r]));
  const handles = new Map(
    (editorsRes.data ?? []).map((e) => [e.user_id, e.handle]),
  );
  const people = new Map((peopleRes.data ?? []).map((p) => [p.id, p]));
  const reels = new Map((reelsRes.data ?? []).map((r) => [r.id, r]));

  return (
    <>
      <ul
        className="mt-6 flex flex-wrap gap-2"
        aria-label="Open flags by category"
      >
        {[...counts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([category, n]) => (
            <li
              key={category}
              className="rounded-pill border border-border px-3 py-1 text-sm"
            >
              {label(CATEGORY_LABEL, category)}{" "}
              <span className="font-semibold">{n}</span>
            </li>
          ))}
      </ul>

      <ul className="mt-6 flex flex-col gap-3">
        {flags.map((f) => {
          const request =
            f.subject_type === "hire_request"
              ? requests.get(f.subject_id)
              : undefined;
          const handle = f.subject_user_id
            ? handles.get(f.subject_user_id)
            : undefined;
          const person = f.subject_user_id
            ? people.get(f.subject_user_id)
            : undefined;
          const reel =
            f.subject_type === "reel" ? reels.get(f.subject_id) : undefined;
          const held = !!request?.held_for_review;
          const requestText = request
            ? [request.project_scope, request.message]
                .filter(Boolean)
                .join("\n\n")
            : null;

          return (
            <li
              key={f.id}
              className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="rounded-pill border border-danger/50 px-2.5 py-0.5 text-xs font-semibold text-danger">
                  {label(CATEGORY_LABEL, f.category)}
                </span>
                <span className="font-semibold">
                  {label(TYPE_LABEL, f.subject_type)}
                </span>
                <span className="text-text-muted">
                  {Math.round(Number(f.confidence) * 100)}% · {f.source} ·{" "}
                  {formatDate(f.created_at)}
                </span>
                {held && (
                  <span className="rounded-pill border border-accent/50 px-2.5 py-0.5 text-xs font-semibold text-accent">
                    Held from recipient
                  </span>
                )}
              </div>

              {f.details && (
                <p className="text-sm text-text-muted">{f.details}</p>
              )}

              <div className="text-sm">
                <span className="text-text-muted">By </span>
                {handle ? (
                  <Link
                    href={`/@${handle}`}
                    className="font-semibold underline"
                  >
                    @{handle}
                  </Link>
                ) : (
                  <span className="font-semibold">
                    {person?.name ?? f.subject_user_id ?? "unknown user"}
                  </span>
                )}
                {f.subject_type === "reel" && (
                  <span className="text-text-muted">
                    {" "}
                    · reel {reel ? `“${reel.title}”` : f.subject_id}
                  </span>
                )}
                {request?.editor_profiles?.handle && (
                  <span className="text-text-muted">
                    {" "}
                    · to{" "}
                    <Link
                      href={`/@${request.editor_profiles.handle}`}
                      className="underline"
                    >
                      @{request.editor_profiles.handle}
                    </Link>{" "}
                    · {request.status}
                  </span>
                )}
              </div>

              {f.subject_type === "hire_request" &&
                (requestText ? (
                  <blockquote className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-bg p-3 text-sm">
                    {requestText}
                  </blockquote>
                ) : (
                  <p className="text-sm text-text-muted">
                    Request {f.subject_id} not found (it may have been deleted).
                  </p>
                ))}

              <FlagButtons flagId={f.id} held={held} />
            </li>
          );
        })}
      </ul>
    </>
  );
}
