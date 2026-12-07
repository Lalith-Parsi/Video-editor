import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { fingerprintVideo } from "@/lib/media/dhash-ffmpeg";
import { recordFlag } from "./moderation";

/** Frames within this many bits (of 64) count as the same picture. */
export const DUPLICATE_MAX_DISTANCE = 6;
/** How many sampled frames must match the same other reel (fewer if fewer frames were usable). */
export const MIN_MATCHING_FRAMES = 2;

export type ReelFingerprintResult =
  | { status: "skipped"; reason: "no_ffmpeg_or_unreadable" }
  | { status: "error"; reason: string }
  | {
      status: "fingerprinted";
      hashes: string[];
      matches: {
        reelId: string;
        editorId: string;
        /** smallest frame distance, in bits of 64 */
        distance: number;
        /** how many of this reel's sampled frames matched */
        frames: number;
      }[];
    };

/**
 * Perceptual fingerprint of a newly uploaded reel: dHash of frames at 10/35/60/85%, stored in
 * reel_fingerprints, then compared with other editors' reels. A near-identical reel gets a
 * "duplicate_reel" flag for admins; nothing is blocked or deleted. Skips quietly without ffmpeg.
 * Run it after the reel row exists, in the uploader's session (userId = the reel's editor).
 */
export async function fingerprintReel(opts: {
  supabase: SupabaseClient<Database>;
  userId: string;
  reelId: string;
  /** http(s) URL or absolute path of the video file */
  videoUrl: string;
}): Promise<ReelFingerprintResult> {
  let hashes: string[] | null;
  try {
    hashes = await fingerprintVideo(opts.videoUrl);
  } catch (error) {
    console.warn("[fingerprint] frame sampling failed", error);
    hashes = null;
  }
  if (!hashes) return { status: "skipped", reason: "no_ffmpeg_or_unreadable" };

  const { error: insertError } = await opts.supabase
    .from("reel_fingerprints")
    .insert({ reel_id: opts.reelId, editor_id: opts.userId, hashes });
  // 23505: already fingerprinted; still worth checking for matches
  if (insertError && insertError.code !== "23505") {
    console.warn(`[fingerprint] couldn't store: ${insertError.message}`);
    return { status: "error", reason: insertError.message };
  }

  // Query frame by frame so a match must hold on several frames, not one lucky pair.
  const perReel = new Map<
    string,
    { editorId: string; frames: number; distance: number }
  >();
  for (const hash of hashes) {
    const { data, error } = await opts.supabase.rpc("similar_reels", {
      p_hashes: [hash],
      p_max_distance: DUPLICATE_MAX_DISTANCE,
    });
    if (error) {
      console.warn(`[fingerprint] similarity check failed: ${error.message}`);
      return { status: "error", reason: error.message };
    }
    for (const m of data ?? []) {
      if (m.reel_id === opts.reelId) continue;
      const seen = perReel.get(m.reel_id);
      perReel.set(m.reel_id, {
        editorId: m.editor_id,
        frames: (seen?.frames ?? 0) + 1,
        distance: Math.min(seen?.distance ?? 64, m.min_distance),
      });
    }
  }

  const needFrames = Math.min(MIN_MATCHING_FRAMES, hashes.length);
  const matches = [...perReel.entries()]
    .filter(([, m]) => m.frames >= needFrames)
    .map(([reelId, m]) => ({
      reelId,
      editorId: m.editorId,
      distance: m.distance,
      frames: m.frames,
    }))
    .sort((a, b) => b.frames - a.frames || a.distance - b.distance);

  if (matches.length > 0) {
    const best = matches[0];
    await recordFlag({
      supabase: opts.supabase,
      subjectType: "reel",
      subjectId: opts.reelId,
      subjectUserId: opts.userId,
      category: "duplicate_reel",
      // 0 bits apart → 0.95, 6 bits → 0.77
      confidence: Math.max(0.5, 0.95 - best.distance * 0.03),
      source: "phash",
      details: `Frames match reel ${best.reelId} by another editor (${best.frames}/${hashes.length} frames, ${best.distance}/64 bits apart)${
        matches.length > 1
          ? `; also ${matches
              .slice(1, 5)
              .map((m) => m.reelId)
              .join(", ")}`
          : ""
      }`,
    });
  }

  return { status: "fingerprinted", hashes, matches };
}
