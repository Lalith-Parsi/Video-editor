import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { DISCIPLINE_SLUGS, isDiscipline } from "@/lib/disciplines";
import { REEL_LIMITS } from "@/lib/media/video-storage";
import { createClient } from "@/lib/supabase/server";
import { requireEditor } from "../guard";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload a reel" };

export default function NewReelPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <Link
        href="/studio/reels"
        className="text-sm text-text-muted hover:text-text"
      >
        ← Your reels
      </Link>
      <h1 className="mt-3 font-display text-3xl font-bold tracking-tight">
        Upload a reel
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        Your best work (an edit, animation, illustration or 3D piece), up to{" "}
        {REEL_LIMITS.freeMaxDurationS} seconds. Hirers see it on your profile
        and in the feed.
      </p>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-surface" />}
      >
        <UploadFormLoader />
      </Suspense>
    </main>
  );
}

async function UploadFormLoader() {
  const viewer = await requireEditor("/studio/reels/new");
  const supabase = await createClient();
  const [{ count }, { data: editor }] = await Promise.all([
    supabase
      .from("reels")
      .select("id", { count: "exact", head: true })
      .eq("editor_id", viewer.user.id)
      .neq("status", "removed"),
    supabase
      .from("editor_profiles")
      .select("primary_discipline, secondary_disciplines")
      .eq("user_id", viewer.user.id)
      .maybeSingle(),
  ]);
  const disciplines = [
    editor?.primary_discipline,
    ...(editor?.secondary_disciplines ?? []),
  ].filter(isDiscipline);

  return (
    <UploadForm
      userId={viewer.user.id}
      used={count ?? 0}
      limit={REEL_LIMITS.freeMaxReels}
      disciplines={disciplines.length ? disciplines : [...DISCIPLINE_SLUGS]}
    />
  );
}
