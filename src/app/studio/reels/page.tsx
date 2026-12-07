import type { Metadata } from "next";
import { Suspense } from "react";
import { RecommendedHirers } from "@/components/ai/recommended-hirers";
import { REEL_LIMITS, videoStorage } from "@/lib/media/video-storage";
import { REEL_COLUMNS } from "@/lib/reels";
import { createClient } from "@/lib/supabase/server";
import { requireEditor } from "./guard";
import { StudioReels, type StudioReel } from "./studio-reels";

export const metadata: Metadata = { title: "Your reels" };

export default function StudioReelsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-6 py-12">
      <Suspense>
        <div className="mb-10 empty:hidden">
          <RecommendedHirers limit={4} />
        </div>
      </Suspense>
      <Suspense
        fallback={
          <div aria-busy="true" className="flex flex-col gap-6">
            <div className="h-10 w-48 rounded-sm bg-surface" />
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div className="aspect-[9/16] rounded-md bg-surface" />
              <div className="aspect-[9/16] rounded-md bg-surface" />
              <div className="aspect-[9/16] rounded-md bg-surface" />
            </div>
          </div>
        }
      >
        <StudioReelsLoader />
      </Suspense>
    </main>
  );
}

async function StudioReelsLoader() {
  const viewer = await requireEditor("/studio/reels");
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("reels")
    .select(REEL_COLUMNS)
    .eq("editor_id", viewer.user.id)
    .neq("status", "removed")
    .order("created_at", { ascending: false });

  const reels = rows ?? [];
  const ids = reels.map((r) => r.id);
  const { data: pairs } = ids.length
    ? await supabase
        .from("reel_pairs")
        .select("before_reel_id, after_reel_id")
        .in("after_reel_id", ids)
    : { data: [] };

  const items: StudioReel[] = reels.map((r) => {
    const asAfter = pairs?.find((p) => p.after_reel_id === r.id);
    const asBefore = pairs?.find((p) => p.before_reel_id === r.id);
    return {
      id: r.id,
      title: r.title,
      durationS: r.duration_s,
      status: r.status,
      videoUrl: videoStorage.videoUrl(r.storage_path),
      posterUrl: videoStorage.posterUrl(r.poster_path),
      sourceUrl: r.source_url,
      pairedWith: asAfter
        ? { role: "after", otherId: asAfter.before_reel_id }
        : asBefore
          ? { role: "before", otherId: asBefore.after_reel_id }
          : null,
    };
  });

  return (
    <StudioReels
      reels={items}
      limit={REEL_LIMITS.freeMaxReels}
      handle={viewer.editorHandle}
    />
  );
}
