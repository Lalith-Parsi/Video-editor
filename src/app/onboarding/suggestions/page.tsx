import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RecommendedHirers } from "@/components/ai/recommended-hirers";
import { RecommendedTalent } from "@/components/ai/recommended-talent";
import { isTalentRole } from "@/lib/agencies";
import { requireViewer } from "@/lib/auth";

export const metadata: Metadata = { title: "Your first matches" };

export default function SuggestionsPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Your first matches
      </h1>
      <Suspense fallback={<MatchesSkeleton />}>
        <Suggestions />
      </Suspense>
    </main>
  );
}

function MatchesSkeleton() {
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

const buttonClass =
  "flex min-h-12 items-center justify-center rounded-lg px-6 font-bold";

async function Suggestions() {
  const viewer = await requireViewer("/onboarding/suggestions");
  const role = viewer.profile?.role;
  if (!role) redirect("/onboarding/role");

  if (isTalentRole(role)) {
    return (
      <>
        <p className="mt-2 mb-8 text-text-muted">
          Hirers whose projects fit the work you showed us.
        </p>
        <Suspense fallback={<MatchesSkeleton />}>
          <RecommendedHirers title="Hirers looking for work like yours" />
        </Suspense>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link
            href={viewer.editorHandle ? `/@${viewer.editorHandle}` : "/"}
            className={`${buttonClass} bg-accent text-on-accent`}
          >
            View your profile
          </Link>
          <Link
            href="/studio/reels"
            className={`${buttonClass} border border-border hover:border-text-muted`}
          >
            Add more reels
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <p className="mt-2 mb-8 text-text-muted">
        Creators and agencies whose work fits what you&apos;re hiring for.
      </p>
      <Suspense fallback={<MatchesSkeleton />}>
        <RecommendedTalent
          layout="grid"
          limit={6}
          title="Matched to your brief"
        />
      </Suspense>
      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/explore"
          className={`${buttonClass} bg-accent text-on-accent`}
        >
          Browse everyone
        </Link>
        <Link
          href="/onboarding/needs"
          className={`${buttonClass} border border-border hover:border-text-muted`}
        >
          Edit what I&apos;m looking for
        </Link>
      </div>
    </>
  );
}
