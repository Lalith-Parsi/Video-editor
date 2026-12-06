"use client";

// INTERFACE STUB — the full player is being built (autoplay in view, mute, progress, keys,
// reduced motion, before/after). Import and use it with these props.
import type { PlayerReel } from "@/lib/reels";

export type ReelPlayerProps = {
  reel: PlayerReel;
  /** Autoplay (muted) when at least 60% visible. Ignored when the user prefers reduced motion. Default true. */
  autoPlayInView?: boolean;
  /** Called once per mount the first time playback starts (for reel_play events). */
  onFirstPlay?: (reelId: string) => void;
  /** Extra classes for the outer element; the player fills its box at 9:16 by default. */
  className?: string;
};

export function ReelPlayer({ reel, className }: ReelPlayerProps) {
  return (
    <div
      className={`relative aspect-[9/16] overflow-hidden rounded-xl bg-surface ${className ?? ""}`}
    >
      {reel.videoUrl && (
        <video
          src={reel.videoUrl}
          poster={reel.posterUrl ?? undefined}
          muted
          playsInline
          controls
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}
