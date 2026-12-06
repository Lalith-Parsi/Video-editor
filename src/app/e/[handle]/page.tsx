import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { Avatar } from "@/components/avatar";
import { HireButton } from "@/components/hire-button";
import { SaveButton } from "@/components/save-button";
import { ReelGrid } from "@/components/reel-grid";
import { getViewer } from "@/lib/auth";
import { disciplineLabel } from "@/lib/disciplines";
import { logEvent } from "@/lib/events";
import { formatTurnaround, formatUsd } from "@/lib/format";
import { countryFlag, formatLocation } from "@/lib/geo";
import { REEL_COLUMNS, toPlayerReels } from "@/lib/reels";
import { createClient } from "@/lib/supabase/server";
import { availabilityLabel } from "@/lib/validation/editor";

const getEditor = cache(async (rawHandle: string) => {
  const handle = decodeURIComponent(rawHandle).replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9_]{3,30}$/.test(handle)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("editor_profiles")
    .select(
      "user_id, handle, headline, bio, niches, styles, tools, languages, rate_min_cents, turnaround_days, availability, primary_discipline, secondary_disciplines, profiles!editor_profiles_user_id_fkey(name, avatar_url, country, city, timezone)",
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
  if (viewer && !isOwner) await logEvent("profile_view", editor.user_id);

  const supabase = await createClient();
  const { data: saved } = viewer
    ? await supabase
        .from("saves")
        .select("editor_id")
        .eq("user_id", viewer.user.id)
        .eq("editor_id", editor.user_id)
        .maybeSingle()
    : { data: null };
  const { data: reelRows } = await supabase
    .from("reels")
    .select(REEL_COLUMNS)
    .eq("editor_id", editor.user_id)
    .eq("status", "live")
    .order("created_at", { ascending: false });
  const reels = await toPlayerReels(supabase, reelRows ?? []);

  const name = editor.profiles?.name ?? `@${editor.handle}`;
  const rate = formatUsd(editor.rate_min_cents);
  const turnaround = formatTurnaround(editor.turnaround_days);
  const availability = availabilityLabel(editor.availability);
  const primaryLabel = disciplineLabel(editor.primary_discipline);
  const secondaryLabels = editor.secondary_disciplines
    .filter((s) => s !== editor.primary_discipline)
    .map(disciplineLabel)
    .filter((l): l is string => Boolean(l));
  // request-time: the GMT offset depends on today's date
  const location = editor.profiles ? formatLocation(editor.profiles) : null;
  const flag = countryFlag(editor.profiles?.country);
  const identityLine = [primaryLabel, location].filter(Boolean).join(" · ");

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
          {identityLine && (
            <p className="text-sm font-semibold text-text">
              {flag && location && (
                <span aria-hidden="true" className="mr-1.5">
                  {flag}
                </span>
              )}
              {identityLine}
            </p>
          )}
          {secondaryLabels.length > 0 && (
            <ul aria-label="Also does" className="flex flex-wrap gap-1.5">
              {secondaryLabels.map((l) => (
                <li
                  key={l}
                  className="rounded-pill border border-border px-2.5 py-0.5 text-xs text-text-muted"
                >
                  {l}
                </li>
              ))}
            </ul>
          )}
          <p className="text-text-muted">{editor.headline}</p>
          <p className="text-sm text-text-muted">@{editor.handle}</p>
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
          {isOwner && (
            <Link
              href="/studio/reels"
              className="text-sm text-text-muted hover:text-text"
            >
              Manage reels
            </Link>
          )}
        </div>
        {reels.length > 0 ? (
          <div className="mt-4">
            <ReelGrid reels={reels} />
          </div>
        ) : isOwner ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-12 text-center">
            <p className="text-text-muted">
              Hirers decide in seconds. Show them your best edit.
            </p>
            <Link
              href="/studio/reels/new"
              className="flex min-h-12 items-center rounded-lg bg-accent px-6 font-bold text-on-accent"
            >
              Upload your first reel
            </Link>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border px-6 py-12 text-center text-text-muted">
            No reels yet.
          </p>
        )}
      </section>

      {!isOwner && (
        <div className="sticky bottom-0 mt-10 flex items-center gap-4 border-t border-border bg-bg py-4">
          <div className="flex flex-1 flex-col">
            <span className="text-xs text-text-muted">Starting at</span>
            <span className="text-lg font-bold">{rate ?? "Ask"}</span>
          </div>
          <SaveButton
            editorId={editor.user_id}
            initialSaved={Boolean(saved)}
            signedIn={Boolean(viewer)}
            variant="pill"
          />
          <HireButton
            editor={{
              userId: editor.user_id,
              handle: editor.handle,
              name,
              rateMinCents: editor.rate_min_cents,
              primaryDiscipline: editor.primary_discipline,
              timezone: editor.profiles?.timezone ?? null,
            }}
            signedIn={Boolean(viewer)}
          />
        </div>
      )}
    </main>
  );
}
