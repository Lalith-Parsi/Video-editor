import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { nextPathFor, requireViewer } from "@/lib/auth";
import { chooseRole } from "./actions";

export const metadata: Metadata = {
  title: "Choose how you'll use the marketplace",
};

const OPTIONS = [
  {
    role: "editor",
    title: "I'm a creator",
    body: "Editor, animator, illustrator or 3D artist: show your reels, set your rates and get hired.",
  },
  {
    role: "agency",
    title: "We're an agency",
    body: "Full-service team: strategy, production, editing, delivery.",
  },
  {
    role: "hirer",
    title: "I'm hiring",
    body: "Browse creators by their work and send a brief.",
  },
] as const;

export default function RolePage({
  searchParams,
}: PageProps<"/onboarding/role">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <section className="w-full max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight">
          How will you use it?
        </h1>
        <p className="mt-2 text-text-muted">
          You can&apos;t switch this yourself later, so pick the one that fits.
        </p>
        <Suspense
          fallback={
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <div className="min-h-40 rounded-xl bg-surface" />
              <div className="min-h-40 rounded-xl bg-surface" />
              <div className="min-h-40 rounded-xl bg-surface" />
            </div>
          }
        >
          <RoleChoices searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function RoleChoices({
  searchParams,
}: Pick<PageProps<"/onboarding/role">, "searchParams">) {
  const viewer = await requireViewer("/onboarding/role");
  if (viewer.profile?.role) redirect(nextPathFor(viewer));
  const { error } = await searchParams;

  return (
    <>
      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          We couldn&apos;t save that. Try again.
        </p>
      )}
      <form action={chooseRole} className="mt-8 grid gap-4 sm:grid-cols-3">
        {OPTIONS.map((o) => (
          <button
            key={o.role}
            type="submit"
            name="role"
            value={o.role}
            className="flex min-h-40 flex-col justify-between rounded-xl border border-border bg-surface p-6 text-left transition-colors hover:border-accent focus-visible:border-accent focus-visible:outline-none"
          >
            <span className="font-display text-xl font-bold">{o.title}</span>
            <span className="text-text-muted">{o.body}</span>
          </button>
        ))}
      </form>
    </>
  );
}
