/**
 * Where reel videos and posters live. Today: Supabase Storage bucket "reels".
 * Swap this module's internals for Cloudflare Stream later; callers only use
 * paths/ids and the functions below.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { storagePublicUrl } from "./public-url";

export const REEL_LIMITS = {
  freeMaxDurationS: 60,
  freeMaxReels: 10,
  maxBytes: 100 * 1024 * 1024,
  videoMimeTypes: ["video/mp4", "video/webm", "video/quicktime"] as const,
  posterMimeTypes: ["image/jpeg", "image/webp"] as const,
};

type Client = SupabaseClient<Database>;

const extFor = (mime: string) =>
  ({
    "video/mp4": "mp4",
    "video/webm": "webm",
    "video/quicktime": "mov",
    "image/jpeg": "jpg",
    "image/webp": "webp",
  })[mime] ?? "bin";

export const videoStorage = {
  /** Playback URL for a stored reel video. */
  videoUrl(path: string | null | undefined): string | null {
    return path ? storagePublicUrl("reels", path) : null;
  },

  /** URL for a stored poster frame. */
  posterUrl(path: string | null | undefined): string | null {
    return path ? storagePublicUrl("reels", path) : null;
  },

  /** Uploads from the browser straight to storage under "<userId>/…". Returns the object path. */
  async upload(
    supabase: Client,
    userId: string,
    file: Blob,
    kind: "video" | "poster",
  ): Promise<{ path: string } | { error: string }> {
    const id = crypto.randomUUID();
    const path = `${userId}/${kind === "poster" ? "posters/" : ""}${id}.${extFor(file.type)}`;
    const { error } = await supabase.storage
      .from("reels")
      .upload(path, file, {
        contentType: file.type,
        cacheControl: "31536000",
        upsert: false,
      });
    return error ? { error: error.message } : { path };
  },

  /** Deletes stored objects (video and/or poster). Ignores empty paths. */
  async remove(
    supabase: Client,
    paths: (string | null | undefined)[],
  ): Promise<void> {
    const list = paths.filter((p): p is string => Boolean(p));
    if (list.length) await supabase.storage.from("reels").remove(list);
  },
};
