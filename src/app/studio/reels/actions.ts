"use server";

import { revalidatePath } from "next/cache";
import { fingerprintReel } from "@/lib/ai/features/reel-fingerprint";
import { z } from "zod";
import { logEvent } from "@/lib/events";
import { videoStorage } from "@/lib/media/video-storage";
import { refreshTalentEmbedding } from "@/lib/ai/match";
import { createClient } from "@/lib/supabase/server";
import { requireEditor } from "./guard";
import {
  createReelSchema,
  type CreateReelField,
  type CreateReelInput,
} from "./schema";

export type CreateReelResult =
  | { ok: true; id: string }
  | {
      ok: false;
      errors: Partial<Record<CreateReelField | "form", string>>;
    };

export type ReelActionResult = { ok: true } | { ok: false; error: string };

const FIELDS: CreateReelField[] = [
  "title",
  "discipline",
  "niche",
  "style",
  "format",
  "video",
  "sourceUrl",
];

/** Maps the free-plan trigger errors (hint reel_too_long / reel_limit) to friendly copy. */
function limitMessage(error: { hint?: string | null; message?: string }) {
  if (error.hint === "reel_too_long") {
    return "Free plan reels can be at most 60 seconds. Trim it and try again.";
  }
  if (error.hint === "reel_limit") {
    return "You've used all 10 reels on the free plan. Delete one to upload another.";
  }
  return null;
}

/**
 * Saves a reel whose video and poster were already uploaded from the browser
 * (or a YouTube/TikTok/Instagram link). Uploaded objects are removed if the save fails.
 */
export async function createReel(
  input: CreateReelInput,
): Promise<CreateReelResult> {
  const viewer = await requireEditor("/studio/reels/new");
  const userId = viewer.user.id;
  const supabase = await createClient();

  // Only ever touch objects in this user's own folder.
  const own = (p: unknown) =>
    typeof p === "string" && p.startsWith(`${userId}/`) && !p.includes("..")
      ? p
      : null;
  const uploaded = [own(input?.storagePath), own(input?.posterPath)];
  const cleanup = () => videoStorage.remove(supabase, uploaded);

  const parsed = createReelSchema.safeParse(input);
  if (!parsed.success) {
    await cleanup();
    const fieldErrors = z.flattenError(parsed.error).fieldErrors as Record<
      string,
      string[] | undefined
    >;
    const errors: Partial<Record<CreateReelField | "form", string>> = {};
    for (const field of FIELDS) {
      const msg = fieldErrors[field]?.[0];
      if (msg) errors[field] = msg;
    }
    if (fieldErrors.durationS?.[0]) errors.video = fieldErrors.durationS[0];
    if (fieldErrors.storagePath?.[0] || fieldErrors.posterPath?.[0]) {
      errors.form = "Upload failed. Try again.";
    }
    if (Object.keys(errors).length === 0) {
      errors.form = "Check the form and try again.";
    }
    return { ok: false, errors };
  }

  const d = parsed.data;
  if (
    (d.storagePath && !own(d.storagePath)) ||
    (d.posterPath && !own(d.posterPath))
  ) {
    await cleanup();
    return { ok: false, errors: { form: "Upload failed. Try again." } };
  }

  const { data, error } = await supabase
    .from("reels")
    .insert({
      editor_id: userId,
      title: d.title,
      discipline: d.discipline ?? null,
      niche: d.niche,
      style: d.style,
      format: d.format,
      storage_path: d.storagePath,
      poster_path: d.storagePath ? d.posterPath : null,
      duration_s: d.durationS,
      source_url: d.storagePath ? null : d.sourceUrl,
    })
    .select("id")
    .single();

  if (error || !data) {
    await cleanup();
    const friendly = error ? limitMessage(error) : null;
    return {
      ok: false,
      errors: { form: friendly ?? "We couldn't save your reel. Try again." },
    };
  }

  // Trust & safety: fingerprint frames to catch re-uploaded / stolen reels (needs ffmpeg;
  // skipped quietly otherwise). Matches go to the admin queue, nothing is blocked.
  if (d.storagePath) {
    await fingerprintReel({
      supabase,
      userId,
      reelId: data.id,
      videoUrl: videoStorage.videoUrl(d.storagePath)!,
    });
  }

  // A link-only reel never has a poster; drop one if the client sent it anyway.
  if (!d.storagePath && d.posterPath) {
    await videoStorage.remove(supabase, [own(d.posterPath)]);
  }

  await logEvent("reel_uploaded", data.id);
  await refreshTalentEmbedding(supabase, userId);
  revalidatePath("/", "layout");
  return { ok: true, id: data.id };
}

const uuid = z.uuid();

/** Deletes one of the viewer's reels, then its stored video and poster. */
export async function deleteReel(id: string): Promise<ReelActionResult> {
  const viewer = await requireEditor("/studio/reels");
  if (!uuid.safeParse(id).success) {
    return { ok: false, error: "That reel doesn't exist." };
  }
  const supabase = await createClient();
  const { data: reel } = await supabase
    .from("reels")
    .select("id, storage_path, poster_path")
    .eq("id", id)
    .eq("editor_id", viewer.user.id)
    .maybeSingle();
  if (!reel) return { ok: false, error: "That reel doesn't exist." };

  const { error } = await supabase
    .from("reels")
    .delete()
    .eq("id", id)
    .eq("editor_id", viewer.user.id);
  if (error) {
    return { ok: false, error: "We couldn't delete that reel. Try again." };
  }

  await videoStorage.remove(supabase, [reel.storage_path, reel.poster_path]);
  await logEvent("reel_deleted", id);
  await refreshTalentEmbedding(supabase, viewer.user.id);
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Links raw footage ("before") to a finished reel ("after"). Each reel can be in one pair. */
export async function pairReels(
  beforeId: string,
  afterId: string,
): Promise<ReelActionResult> {
  const viewer = await requireEditor("/studio/reels");
  if (!uuid.safeParse(beforeId).success || !uuid.safeParse(afterId).success) {
    return { ok: false, error: "Pick a before reel and an after reel." };
  }
  if (beforeId === afterId) {
    return { ok: false, error: "Pick two different reels." };
  }

  const supabase = await createClient();
  const ids = [beforeId, afterId];
  const { data: reels } = await supabase
    .from("reels")
    .select("id, storage_path, status")
    .eq("editor_id", viewer.user.id)
    .in("id", ids)
    .neq("status", "removed");
  if (!reels || reels.length !== 2) {
    return { ok: false, error: "Both reels must be your own." };
  }
  if (reels.some((r) => !r.storage_path)) {
    return {
      ok: false,
      error: "Before/after needs two uploaded videos, not links.",
    };
  }

  const { data: existing } = await supabase
    .from("reel_pairs")
    .select("after_reel_id")
    .or(
      `before_reel_id.in.(${ids.join(",")}),after_reel_id.in.(${ids.join(",")})`,
    )
    .limit(1);
  if (existing && existing.length > 0) {
    return {
      ok: false,
      error: "One of those reels is already in a pair. Unpair it first.",
    };
  }

  const { error } = await supabase
    .from("reel_pairs")
    .insert({ before_reel_id: beforeId, after_reel_id: afterId });
  if (error) {
    return {
      ok: false,
      error:
        error.code === "23505"
          ? "One of those reels is already in a pair. Unpair it first."
          : "We couldn't pair those reels. Try again.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes the before/after pair whose "after" reel is `afterId`. */
export async function unpairReels(afterId: string): Promise<ReelActionResult> {
  await requireEditor("/studio/reels");
  if (!uuid.safeParse(afterId).success) {
    return { ok: false, error: "That pair doesn't exist." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("reel_pairs")
    .delete()
    .eq("after_reel_id", afterId);
  if (error) {
    return { ok: false, error: "We couldn't unpair those reels. Try again." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
