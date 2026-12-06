import { supabaseUrl } from "@/lib/env";

export type Bucket = "avatars" | "reels";

/** Public URL for an object in a public storage bucket. */
export function storagePublicUrl(bucket: Bucket, path: string): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return `${supabaseUrl()}/storage/v1/object/public/${bucket}/${encoded}`;
}

/** profiles.avatar_url holds either a storage path in "avatars" or an absolute URL (e.g. from Google). */
export function avatarSrc(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null;
  return /^https?:\/\//.test(avatarUrl)
    ? avatarUrl
    : storagePublicUrl("avatars", avatarUrl);
}
