"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { HireButton } from "@/components/hire-button";
import { ReelPlayer } from "@/components/reel-player";
import { SaveButton } from "@/components/save-button";
import { logReelPlay } from "@/lib/client-events";
import { disciplineLabel } from "@/lib/disciplines";
import { countryFlag } from "@/lib/geo";
import type { ExploreItem } from "./types";

function Chevron({ dir }: { dir: "up" | "down" }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === "up" ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

const roundButton =
  "flex h-11 w-11 items-center justify-center rounded-pill border border-white/15 bg-black/45 text-white backdrop-blur transition-colors hover:bg-black/65 disabled:opacity-40";

export function ExploreFeed({
  items,
  startIndex,
  signedIn,
  viewerId,
}: {
  items: ExploreItem[];
  startIndex: number;
  signedIn: boolean;
  viewerId: string | null;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(startIndex);

  const goTo = useCallback(
    (index: number, behavior: ScrollBehavior = "smooth") => {
      const el = scrollerRef.current?.children[index] as
        HTMLElement | undefined;
      if (!el) return;
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      el.scrollIntoView({
        behavior: reduce ? "auto" : behavior,
        block: "start",
      });
    },
    [],
  );

  // Jump to the reel the grid opened, without animating.
  useEffect(() => {
    if (startIndex > 0) goTo(startIndex, "auto");
  }, [startIndex, goTo]);

  // Track which reel is on screen.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(Number((entry.target as HTMLElement).dataset.index));
          }
        }
      },
      { root, threshold: 0.6 },
    );
    for (const child of root.children) observer.observe(child);
    return () => observer.disconnect();
  }, [items]);

  // Up/down arrow keys move between reels (unless typing or a dialog is open).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable='true'], [role='slider']",
        ) ||
        document.querySelector("[aria-modal='true']")
      ) {
        return;
      }
      e.preventDefault();
      const next =
        e.key === "ArrowDown"
          ? Math.min(active + 1, items.length - 1)
          : Math.max(active - 1, 0);
      goTo(next);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, items.length, goTo]);

  return (
    <div
      ref={scrollerRef}
      aria-label="Reels"
      className="min-h-0 flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
    >
      {items.map(({ reel, editor, saved }, index) => {
        const isSelf = viewerId === editor.userId;
        const tags = [
          disciplineLabel(reel.discipline ?? editor.primaryDiscipline),
          reel.niche,
          reel.style,
          reel.format === "short" ? "Short form" : "Long form",
        ].filter((t): t is string => !!t);

        return (
          <section
            key={reel.id}
            data-index={index}
            aria-label={`${reel.title} by ${editor.name}`}
            aria-roledescription="reel"
            className="flex h-full snap-start snap-always flex-col items-center gap-3 px-4 pt-3 pb-4"
          >
            <div className="relative min-h-0 w-full max-w-full flex-1">
              <div className="relative mx-auto aspect-[9/16] h-full max-w-full overflow-hidden rounded-xl bg-surface">
                <ReelPlayer
                  reel={reel}
                  onFirstPlay={logReelPlay}
                  className="h-full w-full"
                />

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-16 pb-4">
                  <ul className="mb-3 flex flex-wrap gap-1.5">
                    {tags.map((t) => (
                      <li
                        key={t}
                        className="rounded-pill bg-white/15 px-2.5 py-1 text-xs font-semibold text-white backdrop-blur"
                      >
                        {t}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/@${editor.handle}`}
                    className="pointer-events-auto flex min-h-11 items-center gap-3 pr-14"
                  >
                    <Avatar
                      name={editor.name}
                      fallback={editor.handle}
                      url={editor.avatarUrl}
                      size={40}
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-white">
                        {editor.name}
                      </span>
                      {editor.headline && (
                        <span className="truncate text-sm text-white/75">
                          {editor.headline}
                        </span>
                      )}
                      {editor.location && (
                        <span className="truncate text-sm text-white/75">
                          {editor.country && (
                            <span aria-hidden="true">
                              {countryFlag(editor.country)}{" "}
                            </span>
                          )}
                          {editor.location}
                        </span>
                      )}
                    </span>
                  </Link>
                </div>

                <div className="absolute right-3 bottom-24 flex flex-col gap-3">
                  {!isSelf && (
                    <SaveButton
                      key={`${editor.userId}-${saved}`}
                      editorId={editor.userId}
                      initialSaved={saved}
                      signedIn={signedIn}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => goTo(index - 1)}
                    disabled={index === 0}
                    aria-label="Previous reel"
                    className={roundButton}
                  >
                    <Chevron dir="up" />
                  </button>
                  <button
                    type="button"
                    onClick={() => goTo(index + 1)}
                    disabled={index === items.length - 1}
                    aria-label="Next reel"
                    className={roundButton}
                  >
                    <Chevron dir="down" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex w-full max-w-md gap-3">
              <Link
                href={`/@${editor.handle}`}
                className="flex min-h-12 flex-1 items-center justify-center rounded-lg border border-border px-4 font-semibold hover:border-text-muted"
              >
                View profile
              </Link>
              {!isSelf && (
                <HireButton
                  editor={{
                    userId: editor.userId,
                    handle: editor.handle,
                    name: editor.name,
                    rateMinCents: editor.rateMinCents,
                    primaryDiscipline: editor.primaryDiscipline,
                    timezone: editor.timezone,
                    kind: editor.kind,
                  }}
                  signedIn={signedIn}
                  className="flex min-h-12 flex-1 items-center justify-center rounded-lg bg-accent px-4 font-bold text-on-accent hover:brightness-110"
                />
              )}
            </div>
            <span className="sr-only">
              Reel {index + 1} of {items.length}
              {index === active ? " (current)" : ""}
            </span>
          </section>
        );
      })}
    </div>
  );
}
