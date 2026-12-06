"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { formatDuration, sourceLabel } from "@/components/reel-player";
import { deleteReel, pairReels, unpairReels } from "./actions";

export type StudioReel = {
  id: string;
  title: string;
  durationS: number | null;
  status: "processing" | "live" | "removed";
  videoUrl: string | null;
  posterUrl: string | null;
  sourceUrl: string | null;
  pairedWith: { role: "before" | "after"; otherId: string } | null;
};

const selectClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text focus:border-accent focus:outline-none";

function Thumb({ reel }: { reel: StudioReel }) {
  if (reel.posterUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- storage host isn't configured for next/image
      <img
        src={reel.posterUrl}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover"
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
        className="h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="flex h-full w-full items-center justify-center p-3 text-center text-xs text-text-muted">
      Link on {sourceLabel(reel.sourceUrl)}
    </div>
  );
}

export function StudioReels({
  reels,
  limit,
  handle,
}: {
  reels: StudioReel[];
  limit: number;
  handle: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<StudioReel | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [afterId, setAfterId] = useState("");
  const [beforeId, setBeforeId] = useState("");

  const atLimit = reels.length >= limit;
  const titleOf = (id: string) =>
    reels.find((r) => r.id === id)?.title ?? "another reel";
  const pairable = reels.filter((r) => r.videoUrl && !r.pairedWith);

  function openDelete(reel: StudioReel) {
    setToDelete(reel);
    setError(null);
    dialogRef.current?.showModal();
  }

  function confirmDelete() {
    const reel = toDelete;
    if (!reel) return;
    startTransition(async () => {
      const res = await deleteReel(reel.id);
      dialogRef.current?.close();
      if (!res.ok) setError(res.error);
    });
  }

  function pair() {
    setError(null);
    if (!afterId || !beforeId) {
      setError("Pick an after reel and a before reel.");
      return;
    }
    startTransition(async () => {
      const res = await pairReels(beforeId, afterId);
      if (res.ok) {
        setAfterId("");
        setBeforeId("");
      } else setError(res.error);
    });
  }

  function unpair(id: string) {
    setError(null);
    startTransition(async () => {
      const res = await unpairReels(id);
      if (!res.ok) setError(res.error);
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            Your reels
          </h1>
          <p className="mt-1 text-text-muted">
            {reels.length} of {limit} reels used ·{" "}
            <Link href={`/@${handle}`} className="underline hover:text-text">
              View profile
            </Link>
          </p>
        </div>
        {atLimit ? (
          <div className="flex flex-col items-start gap-1 sm:items-end">
            <span
              aria-disabled="true"
              className="flex min-h-12 cursor-not-allowed items-center rounded-lg bg-accent px-6 font-bold text-on-accent opacity-50"
            >
              Upload reel
            </span>
            <span className="text-xs text-text-muted">
              Free plan limit reached. Delete a reel to upload another.
            </span>
          </div>
        ) : (
          <Link
            href="/studio/reels/new"
            className="flex min-h-12 items-center rounded-lg bg-accent px-6 font-bold text-on-accent"
          >
            Upload reel
          </Link>
        )}
      </header>

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {reels.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-16 text-center">
          <p className="font-display text-lg font-bold">No reels yet</p>
          <p className="text-text-muted">
            Upload your best edit. Hirers decide in seconds.
          </p>
          <Link
            href="/studio/reels/new"
            className="mt-2 flex min-h-12 items-center rounded-lg bg-accent px-6 font-bold text-on-accent"
          >
            Upload your first reel
          </Link>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {reels.map((reel) => (
            <li key={reel.id} className="flex flex-col gap-2">
              <div className="relative aspect-[9/16] overflow-hidden rounded-md bg-surface">
                <Thumb reel={reel} />
                {reel.durationS != null && (
                  <span className="absolute right-2 bottom-2 rounded-pill bg-black/60 px-2 py-0.5 text-xs font-semibold text-white">
                    {formatDuration(reel.durationS)}
                  </span>
                )}
                {reel.status === "processing" && (
                  <span className="absolute top-2 left-2 rounded-pill bg-black/60 px-2 py-0.5 text-xs text-white">
                    Processing
                  </span>
                )}
                {reel.pairedWith && (
                  <span className="absolute top-2 right-2 rounded-pill bg-accent px-2 py-0.5 text-xs font-bold text-on-accent">
                    {reel.pairedWith.role === "after" ? "After" : "Before"}
                  </span>
                )}
              </div>
              <p className="line-clamp-2 text-sm font-semibold">{reel.title}</p>
              {reel.pairedWith && (
                <p className="text-xs text-text-muted">
                  {reel.pairedWith.role === "after"
                    ? `Before: ${titleOf(reel.pairedWith.otherId)}`
                    : `Raw footage for ${titleOf(reel.pairedWith.otherId)}`}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {reel.pairedWith?.role === "after" && (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => unpair(reel.id)}
                    className="min-h-11 rounded-pill border border-border px-4 text-sm hover:border-text-muted disabled:opacity-60"
                  >
                    Unpair
                  </button>
                )}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => openDelete(reel)}
                  aria-label={`Delete ${reel.title}`}
                  className="min-h-11 rounded-pill border border-border px-4 text-sm text-danger hover:border-danger disabled:opacity-60"
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {reels.length > 0 && (
        <section className="flex flex-col gap-4 rounded-xl border border-border p-5">
          <div>
            <h2 className="font-display text-lg font-bold">Before / After</h2>
            <p className="mt-1 text-sm text-text-muted">
              Pair your raw footage with the finished edit. Viewers can flip
              between them; the raw clip is hidden from your grid. Both must be
              uploaded videos, and each reel can be in one pair.
            </p>
          </div>
          {pairable.length < 2 ? (
            <p className="text-sm text-text-muted">
              You need two uploaded videos that aren&apos;t already paired.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
              <div className="flex flex-col gap-2">
                <label htmlFor="pair-after" className="text-sm font-semibold">
                  After (finished edit)
                </label>
                <select
                  id="pair-after"
                  value={afterId}
                  onChange={(e) => setAfterId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Choose a reel</option>
                  {pairable
                    .filter((r) => r.id !== beforeId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="pair-before" className="text-sm font-semibold">
                  Before (raw footage)
                </label>
                <select
                  id="pair-before"
                  value={beforeId}
                  onChange={(e) => setBeforeId(e.target.value)}
                  className={selectClass}
                >
                  <option value="">Choose a reel</option>
                  {pairable
                    .filter((r) => r.id !== afterId)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.title}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                onClick={pair}
                disabled={pending}
                className="min-h-12 rounded-lg bg-accent px-6 font-bold text-on-accent disabled:opacity-60"
              >
                Pair
              </button>
            </div>
          )}
        </section>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby="delete-title"
        onClose={() => setToDelete(null)}
        className="m-auto w-[min(92vw,420px)] rounded-xl border border-border bg-surface p-6 text-text backdrop:bg-black/70"
      >
        <h2 id="delete-title" className="font-display text-lg font-bold">
          Delete this reel?
        </h2>
        <p className="mt-2 text-sm text-text-muted">
          &ldquo;{toDelete?.title}&rdquo; and its video will be removed for
          good. This can&apos;t be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="min-h-11 rounded-pill border border-border px-5 text-sm font-semibold hover:border-text-muted"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={pending}
            className="min-h-11 rounded-pill bg-danger px-5 text-sm font-bold text-bg disabled:opacity-60"
          >
            {pending ? "Deleting…" : "Delete"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
