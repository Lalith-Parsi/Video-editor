import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RecommendedHirers } from "@/components/ai/recommended-hirers";
import { RecommendedTalent } from "@/components/ai/recommended-talent";
import { isTalentRole, type TalentKind } from "@/lib/agencies";
import { requireViewer } from "@/lib/auth";

export const metadata: Metadata = { title: "Recommended for you" };

export default function RecommendationsPage({
  searchParams,
}: PageProps<"/recommendations">) {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Recommended for you
      </h1>
      <Suspense fallback={<GridSkeleton />}>
        <Recommendations searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function GridSkeleton() {
  return (
    <div
      aria-busy="true"
      className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="h-44 animate-pulse rounded-lg bg-surface" />
      ))}
    </div>
  );
}

const TABS: { kind: TalentKind; label: string }[] = [
  { kind: "creator", label: "Creators" },
  { kind: "agency", label: "Agencies" },
];

async function Recommendations({
  searchParams,
}: Pick<PageProps<"/recommendations">, "searchParams">) {
  const viewer = await requireViewer("/recommendations");
  const role = viewer.profile?.role;
  if (!role) redirect("/onboarding/role");

  if (isTalentRole(role)) {
    return (
      <>
        <p className="mt-2 mb-8 text-text-muted">
          Hirers who shared projects that fit your work.
        </p>
        <Suspense fallback={<GridSkeleton />}>
          <RecommendedHirers limit={12} />
        </Suspense>
        <p className="mt-8 text-sm text-text-muted">
          Matches come from your profile and reels.{" "}
          <Link
            href="/studio/reels"
            className="font-semibold text-text underline underline-offset-4"
          >
            Add reels
          </Link>{" "}
          to sharpen them.
        </p>
      </>
    );
  }

  const params = await searchParams;
  const kind: TalentKind = params.kind === "agency" ? "agency" : "creator";

  return (
    <>
      <div className="mt-2 mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-text-muted">
          Based on what you told us you&apos;re hiring for.
        </p>
        <Link
          href="/onboarding/needs"
          className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-4 text-sm font-semibold hover:border-text-muted"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
          </svg>
          Edit what I&apos;m looking for
        </Link>
      </div>
      <nav aria-label="Talent type" className="mb-6 flex gap-2">
        {TABS.map((t) => {
          const active = t.kind === kind;
          return (
            <Link
              key={t.kind}
              href={`/recommendations?kind=${t.kind}`}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-pill border px-5 text-sm font-semibold transition-colors ${
                active
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border hover:border-text-muted"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <Suspense key={kind} fallback={<GridSkeleton />}>
        <RecommendedTalent
          kind={kind}
          layout="grid"
          limit={12}
          title={kind === "agency" ? "Agencies for you" : "Creators for you"}
        />
      </Suspense>
    </>
  );
}
