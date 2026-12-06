import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { getViewer } from "@/lib/auth";
import { formatTurnaround, formatUsd } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { availabilityLabel } from "@/lib/validation/editor";

const getEditor = cache(async (rawHandle: string) => {
  const handle = decodeURIComponent(rawHandle).replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("editor_profiles")
    .select(
      "user_id, handle, headline, bio, niches, styles, tools, languages, rate_min_cents, turnaround_days, availability, profiles(name, avatar_url, country)",
    )
    .eq("handle", handle)
    .maybeSingle();
  return data;
});

export async function generateMetadata({
  params,
}: PageProps<"/e/[handle]">): Promise<Metadata> {
  const editor = await getEditor((await params).handle);
  if (!editor) return { title: "Editor not found" };
  const name = editor.profiles?.name ?? `@${editor.handle}`;
  return {
    title: `${name} (@${editor.handle})`,
    description: editor.headline ?? undefined,
  };
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-md bg-surface p-4">
      <span className="text-lg font-bold">{value}</span>
      <span className="text-xs text-text-muted">{label}</span>
    </div>
  );
}

function TagGroup({ title, tags }: { title: string; tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        {title}
      </h3>
      <ul className="flex flex-wrap gap-2">
        {tags.map((t) => (
          <li
            key={t}
            className="rounded-pill border border-border px-3 py-1 text-sm"
          >
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function EditorProfilePage({
  params,
}: PageProps<"/e/[handle]">) {
  return (
    <Suspense
      fallback={
        <main
          className="mx-auto w-full max-w-3xl flex-1 px-6 py-10"
          aria-busy="true"
        >
          <div className="flex items-center gap-5">
            <div className="h-22 w-22 rounded-pill bg-surface" />
            <div className="flex flex-col gap-2">
              <div className="h-8 w-56 rounded-sm bg-surface" />
              <div className="h-4 w-72 rounded-sm bg-surface" />
            </div>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-3">
            <div className="h-20 rounded-md bg-surface" />
            <div className="h-20 rounded-md bg-surface" />
            <div className="h-20 rounded-md bg-surface" />
          </div>
        </main>
      }
    >
      <EditorProfile params={params} />
    </Suspense>
  );
}

async function EditorProfile({
  params,
}: Pick<PageProps<"/e/[handle]">, "params">) {
  const editor = await getEditor((await params).handle);
  if (!editor) notFound();

  const viewer = await getViewer();
  const isOwner = viewer?.user.id === editor.user_id;
  if (viewer && !isOwner) {
    const supabase = await createClient();
    await supabase
      .from("events")
      .insert({
        user_id: viewer.user.id,
        type: "profile_view",
        target_id: editor.user_id,
      });
  }

  const name = editor.profiles?.name ?? `@${editor.handle}`;
  const firstName = name.split(" ")[0];
  const rate = formatUsd(editor.rate_min_cents);
  const turnaround = formatTurnaround(editor.turnaround_days);
  const availability = availabilityLabel(editor.availability);

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <Avatar
          name={editor.profiles?.name ?? null}
          fallback={editor.handle}
          url={editor.profiles?.avatar_url}
          size={88}
        />
        <div className="flex flex-1 flex-col gap-1">
          <h1 className="font-display text-3xl leading-tight font-bold tracking-tight">
            {name}
          </h1>
          <p className="text-text-muted">{editor.headline}</p>
          <p className="text-sm text-text-muted">
            @{editor.handle}
            {editor.profiles?.country ? ` · ${editor.profiles.country}` : ""}
          </p>
        </div>
        {isOwner && (
          <Link
            href="/onboarding/editor"
            className="flex min-h-11 items-center justify-center rounded-pill border border-border px-5 text-sm font-semibold hover:border-text-muted"
          >
            Edit profile
          </Link>
        )}
      </section>

      <section aria-label="Rates" className="mt-8 grid grid-cols-3 gap-3">
        <Stat value={rate ?? "—"} label="Starting at" />
        <Stat value={turnaround ?? "—"} label="Turnaround" />
        <Stat value={availability ?? "—"} label="Availability" />
      </section>

      <section className="mt-8 flex flex-col gap-5">
        <TagGroup title="Niches" tags={editor.niches} />
        <TagGroup title="Styles" tags={editor.styles} />
        <TagGroup title="Tools" tags={editor.tools} />
        <TagGroup title="Languages" tags={editor.languages} />
      </section>

      {editor.bio && (
        <section className="mt-8">
          <h2 className="font-display text-lg font-bold">About</h2>
          <p className="mt-2 whitespace-pre-line text-text-muted">
            {editor.bio}
          </p>
        </section>
      )}

      <section className="mt-10">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold">Reels</h2>
          <span className="text-sm text-text-muted">Coming soon</span>
        </div>
        <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li
              key={i}
              className="flex aspect-[9/16] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-surface/60 text-text-muted"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M8 5v14l11-7z" fill="currentColor" />
              </svg>
              <span className="text-xs">Reel slot</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-text-muted">
          {isOwner
            ? "Reel uploads arrive in the next sprint."
            : `${firstName}'s reels will show here soon.`}
        </p>
      </section>

      {!isOwner && (
        <div className="sticky bottom-0 mt-10 flex items-center gap-4 border-t border-border bg-bg py-4">
          <div className="flex flex-1 flex-col">
            <span className="text-xs text-text-muted">Starting at</span>
            <span className="text-lg font-bold">{rate ?? "Ask"}</span>
          </div>
          <button
            type="button"
            disabled
            title="Hiring opens in a later sprint"
            className="min-h-12 rounded-lg bg-accent px-7 font-bold text-on-accent opacity-60"
          >
            Hire {firstName} · soon
          </button>
        </div>
      )}
    </main>
  );
}
