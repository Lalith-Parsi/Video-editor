import type { Metadata } from "next";
import { Suspense } from "react";
import { formatDate } from "@/app/requests/request-ui";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "../guard";

export const metadata: Metadata = { title: "Feedback" };

const KIND_LABEL: Record<string, string> = {
  bug: "Something broke",
  idea: "Idea",
  love: "Liked",
  other: "Other",
};

export default function AdminFeedbackPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-8">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Tester feedback
      </h1>
      <p className="mt-2 text-text-muted">
        Everything sent with the Feedback button, newest first.
      </p>
      <Suspense
        fallback={<div className="mt-8 h-40 rounded-lg bg-surface" aria-busy="true" />}
      >
        <FeedbackList />
      </Suspense>
    </main>
  );
}

async function FeedbackList() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("feedback")
    .select("id, kind, message, email, page, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) return <p className="mt-8 text-danger">Couldn&apos;t load feedback.</p>;
  if (!data?.length) return <p className="mt-8 text-text-muted">No feedback yet.</p>;

  return (
    <ul className="mt-8 flex flex-col gap-3">
      {data.map((f) => (
        <li key={f.id} className="rounded-lg border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-text-muted">
            <span className="rounded-pill border border-border px-2 py-0.5 font-semibold text-text">
              {KIND_LABEL[f.kind] ?? f.kind}
            </span>
            <span>{formatDate(f.created_at)}</span>
            {f.page && <span>on {f.page}</span>}
            {f.email && <span>· {f.email}</span>}
          </div>
          <p className="mt-2 whitespace-pre-wrap">{f.message}</p>
        </li>
      ))}
    </ul>
  );
}
