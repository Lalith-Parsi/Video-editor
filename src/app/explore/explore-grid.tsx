import Link from "next/link";
import { disciplineLabel } from "@/lib/disciplines";
import { countryFlag, countryName } from "@/lib/geo";
import type { ExploreFilters, ExploreItem } from "./types";
import { exploreHref, type ExploreSearch } from "./url";

function formatDuration(s: number | null): string | null {
  if (s == null) return null;
  const total = Math.round(s);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function ExploreGrid({
  items,
  filters,
  search = null,
}: {
  items: ExploreItem[];
  filters: ExploreFilters;
  /** smart search to keep when opening a reel in the feed */
  search?: ExploreSearch | null;
}) {
  return (
    <div className="flex-1 overflow-y-auto">
      <ul className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
        {items.map(({ reel, editor }) => {
          const duration = formatDuration(reel.durationS);
          const label = disciplineLabel(
            reel.discipline ?? editor.primaryDiscipline,
          );
          const place = editor.city?.trim() || countryName(editor.country);
          return (
            <li key={reel.id}>
              <Link
                href={exploreHref(filters, "feed", reel.id, search)}
                className="group relative block aspect-[9/16] overflow-hidden rounded-lg bg-surface focus-visible:outline-2 focus-visible:outline-accent"
              >
                {reel.posterUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- storage hosts aren't configured for next/image
                  <img
                    src={reel.posterUrl}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                  />
                ) : reel.videoUrl ? (
                  <video
                    src={`${reel.videoUrl}#t=0.1`}
                    muted
                    playsInline
                    preload="metadata"
                    aria-hidden="true"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-text-muted">
                    <svg
                      width="28"
                      height="28"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </div>
                )}
                {label && (
                  <span className="absolute top-2 left-2 max-w-[70%] truncate rounded-pill bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                    {label}
                  </span>
                )}
                {duration && (
                  <span className="absolute top-2 right-2 rounded-pill bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                    {duration}
                  </span>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 pt-10">
                  <p className="line-clamp-2 text-sm font-semibold text-white">
                    {reel.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-white/70">
                    {editor.name}
                  </p>
                  {place && (
                    <p className="mt-0.5 truncate text-xs text-white/70">
                      {editor.country && (
                        <span aria-hidden="true">
                          {countryFlag(editor.country)}{" "}
                        </span>
                      )}
                      {place}
                    </p>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
