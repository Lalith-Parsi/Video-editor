import Link from "next/link";
import { Suspense } from "react";
import { getViewer, nextPathFor } from "@/lib/auth";

export default function Home() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <section className="w-full max-w-xl rounded-xl border border-border bg-surface p-10">
        <span className="inline-block rounded-pill bg-accent px-3 py-1 text-xs font-semibold text-on-accent">
          Now worldwide
        </span>
        <h1 className="mt-6 font-display text-4xl font-bold tracking-tight">
          Hire creative talent by their reels
        </h1>
        <p className="mt-3 text-text-muted">
          Video editors, motion designers, animators, illustrators, 3D and
          Blender artists, worldwide. Watch their reels, shortlist the ones you
          like and send a hire request.
        </p>
        <Suspense
          fallback={<div className="mt-8 h-12 w-40 rounded-lg bg-bg/60" />}
        >
          <HomeCta />
        </Suspense>
      </section>
    </main>
  );
}

async function HomeCta() {
  const viewer = await getViewer();
  const cta = !viewer
    ? { href: "/login", label: "Get started" }
    : !viewer.profile?.role ||
        ((viewer.profile.role === "editor" ||
          viewer.profile.role === "agency") &&
          !viewer.editorHandle)
      ? { href: nextPathFor(viewer), label: "Finish setting up" }
      : viewer.profile.role === "editor" || viewer.profile.role === "agency"
        ? { href: "/studio/reels", label: "Go to my studio" }
        : null;

  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <Link
        href="/explore"
        className="inline-flex min-h-12 items-center rounded-lg bg-accent px-6 font-bold text-on-accent"
      >
        Browse creators
      </Link>
      {cta && (
        <Link
          href={cta.href}
          className="inline-flex min-h-12 items-center rounded-lg border border-border px-6 font-semibold hover:border-text-muted"
        >
          {cta.label}
        </Link>
      )}
    </div>
  );
}
