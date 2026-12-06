import { initials } from "@/lib/format";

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
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar hosts aren't configured for next/image yet
      <img
        src={url}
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
