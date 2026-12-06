import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { videoStorage } from "@/lib/media/video-storage";

export type ReelRow = Database["public"]["Tables"]["reels"]["Row"];

export const REEL_COLUMNS =
  "id, editor_id, storage_path, title, niche, style, format, discipline, duration_s, poster_path, source_url, status, created_at";

/** Everything the ReelPlayer needs; plain data so it can cross the server/client boundary. */
export type PlayerReel = {
  id: string;
  editorId: string;
  title: string;
  discipline: string | null;
  niche: string | null;
  style: string | null;
  format: "short" | "long";
  durationS: number | null;
  videoUrl: string | null; // null for link-only reels
  posterUrl: string | null;
  sourceUrl: string | null; // YouTube/TikTok/Instagram link, never downloaded
  before: {
    id: string;
    videoUrl: string | null;
    posterUrl: string | null;
  } | null;
};

export function toPlayerReel(
  row: ReelRow,
  before: ReelRow | null = null,
): PlayerReel {
  return {
    id: row.id,
    editorId: row.editor_id,
    title: row.title,
    discipline: row.discipline,
    niche: row.niche,
    style: row.style,
    format: row.format,
    durationS: row.duration_s,
    videoUrl: videoStorage.videoUrl(row.storage_path),
    posterUrl: videoStorage.posterUrl(row.poster_path),
    sourceUrl: row.source_url,
    before: before
      ? {
          id: before.id,
          videoUrl: videoStorage.videoUrl(before.storage_path),
          posterUrl: videoStorage.posterUrl(before.poster_path),
        }
      : null,
  };
}

/**
 * Turns reel rows into PlayerReels: attaches each "after" reel's "before" footage and drops
 * reels that are only the "before" half of a pair (they're shown via the toggle instead).
 * Order of `rows` is preserved.
 */
export async function toPlayerReels(
  supabase: SupabaseClient<Database>,
  rows: ReelRow[],
): Promise<PlayerReel[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const { data: pairs } = await supabase
    .from("reel_pairs")
    .select("before_reel_id, after_reel_id")
    .or(
      `after_reel_id.in.(${ids.join(",")}),before_reel_id.in.(${ids.join(",")})`,
    );

  const beforeIds = new Set((pairs ?? []).map((p) => p.before_reel_id));
  const beforeFor = new Map(
    (pairs ?? []).map((p) => [p.after_reel_id, p.before_reel_id]),
  );

  const known = new Map(rows.map((r) => [r.id, r]));
  const missing = [...beforeFor.values()].filter((id) => !known.has(id));
  if (missing.length) {
    const { data } = await supabase
      .from("reels")
      .select(REEL_COLUMNS)
      .in("id", missing);
    for (const r of data ?? []) known.set(r.id, r);
  }

  return rows
    .filter((r) => !beforeIds.has(r.id) || beforeFor.has(r.id))
    .map((r) => toPlayerReel(r, known.get(beforeFor.get(r.id) ?? "") ?? null));
}
