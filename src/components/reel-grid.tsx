"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  formatDuration,
  ReelPlayer,
  sourceLabel,
} from "@/components/reel-player";
import { logReelPlay } from "@/lib/client-events";
import type { PlayerReel } from "@/lib/reels";

function TileMedia({ reel }: { reel: PlayerReel }) {
  if (reel.posterUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- storage host isn't configured for next/image
      <img
        src={reel.posterUrl}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover transition group-hover:scale-[1.03]"
      />
    );
  }
  if (reel.videoUrl) {
    return (
      <video
        src={`${reel.videoUrl}#t=0.5`}
        muted
        playsInline
        preload="metadata"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-surface via-bg to-surface p-3 text-center text-xs text-text-muted">
      Watch on {sourceLabel(reel.sourceUrl)}
    </div>
  );
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={dir === "left" ? "m15 18-6-6 6-6" : "m9 18 6-6-6-6"} />
    </svg>
  );
}

const roundButton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-pill bg-black/45 text-white transition hover:bg-black/60 disabled:opacity-30 focus-visible:outline-2 focus-visible:outline-accent";

export function ReelGrid({ reels }: { reels: PlayerReel[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  // A native modal <dialog> makes the rest of the page inert (focus trap) and closes on Esc.
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open !== null && !d.open) d.showModal();
    if (open === null && d.open) d.close();
  }, [open]);

  const current = open !== null ? reels[open] : null;
  const go = (delta: number) =>
    setOpen((i) =>
      i === null ? i : Math.min(reels.length - 1, Math.max(0, i + delta)),
    );

  function onDialogKeyDown(e: KeyboardEvent<HTMLDialogElement>) {
    // The player handles arrows itself (seek) when it has focus and stops propagation.
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(1);
    }
  }

  return (
    <>
      <ul className="grid grid-cols-3 gap-2 sm:gap-3">
        {reels.map((reel, i) => (
          <li key={reel.id}>
            <button
              type="button"
              onClick={(e) => {
                triggerRef.current = e.currentTarget;
                setOpen(i);
              }}
              aria-label={`Play ${reel.title}${reel.durationS ? `, ${formatDuration(reel.durationS)}` : ""}${reel.before ? ", before and after" : ""}`}
              className="group relative block aspect-[9/16] w-full overflow-hidden rounded-md bg-surface text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <TileMedia reel={reel} />
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pt-8 pb-2"
              >
                <span className="line-clamp-2 text-xs font-semibold text-white sm:text-sm">
                  {reel.title}
                </span>
              </span>
              {reel.durationS != null && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 rounded-pill bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white"
                >
                  {formatDuration(reel.durationS)}
                </span>
              )}
              {reel.before && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 left-2 rounded-pill bg-accent px-2 py-0.5 text-[11px] font-bold text-on-accent"
                >
                  Before/After
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        aria-label={current ? current.title : "Reel"}
        onClose={() => {
          setOpen(null);
          triggerRef.current?.focus();
        }}
        onKeyDown={onDialogKeyDown}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialogRef.current?.close();
        }}
        className="m-0 h-dvh max-h-none w-screen max-w-none bg-black/90 p-0 text-text backdrop:bg-black/80"
      >
        {current && open !== null && (
          <div
            className="flex h-full w-full items-center justify-center gap-3 px-3 py-14 sm:gap-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) dialogRef.current?.close();
            }}
          >
            <button
              type="button"
              aria-label="Previous reel"
              disabled={open === 0}
              onClick={() => go(-1)}
              className={`${roundButton} hidden sm:flex`}
            >
              <Chevron dir="left" />
            </button>

            <div className="flex flex-col items-center gap-3">
              <ReelPlayer
                key={current.id}
                reel={current}
                onFirstPlay={logReelPlay}
                className="h-[min(calc(100dvh-10rem),calc((100vw-2rem)*16/9))] w-auto sm:h-[min(calc(100dvh-10rem),calc((100vw-10rem)*16/9))]"
              />
              <p className="max-w-[60ch] text-center text-sm text-white">
                <span className="font-semibold">{current.title}</span>
                {[current.niche, current.style].filter(Boolean).length > 0 && (
                  <span className="text-white/60">
                    {" "}
                    ·{" "}
                    {[current.niche, current.style].filter(Boolean).join(" · ")}
                  </span>
                )}
                <span className="sr-only">
                  {" "}
                  Reel {open + 1} of {reels.length}
                </span>
              </p>
            </div>

            <button
              type="button"
              aria-label="Next reel"
              disabled={open === reels.length - 1}
              onClick={() => go(1)}
              className={`${roundButton} hidden sm:flex`}
            >
              <Chevron dir="right" />
            </button>

            <div className="absolute top-3 right-3 flex gap-2">
              <button
                type="button"
                aria-label="Previous reel"
                disabled={open === 0}
                onClick={() => go(-1)}
                className={`${roundButton} sm:hidden`}
              >
                <Chevron dir="left" />
              </button>
              <button
                type="button"
                aria-label="Next reel"
                disabled={open === reels.length - 1}
                onClick={() => go(1)}
                className={`${roundButton} sm:hidden`}
              >
                <Chevron dir="right" />
              </button>
              <button
                type="button"
                autoFocus
                aria-label="Close"
                onClick={() => dialogRef.current?.close()}
                className={roundButton}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
