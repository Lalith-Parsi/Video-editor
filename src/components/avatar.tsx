import { initials } from "@/lib/format";
import { avatarSrc } from "@/lib/media/public-url";

/** Accepts a raw profiles.avatar_url (storage path or absolute URL) or a blob:/data: preview URL. */
function resolveAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(blob|data):/.test(url)) return url;
  return avatarSrc(url);
}

export function Avatar({
  name,
  fallback,
  url,
  size = 72,
}: {
  name: string | null;
  fallback: string;
  url?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size / 3) };
  const src = resolveAvatarUrl(url);
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar hosts aren't configured for next/image yet
      <img
        src={src}
        alt=""
        style={style}
        className="shrink-0 rounded-pill object-cover"
      />
    );
  }
  return (
    <div
      aria-hidden="true"
      style={style}
      className="flex shrink-0 items-center justify-center rounded-pill bg-accent font-bold text-on-accent"
    >
      {initials(name, fallback)}
    </div>
  );
}
