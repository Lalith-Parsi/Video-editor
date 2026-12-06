"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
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

/** "0:07", "1:05". */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds)) return "";
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Human name of the platform a link-only reel lives on. */
export function sourceLabel(url: string | null | undefined): string {
  if (!url) return "the original";
  try {
    const host = new URL(url).hostname.replace(/^www\.|^m\./, "");
    if (host === "youtu.be" || host.endsWith("youtube.com")) return "YouTube";
    if (host.endsWith("tiktok.com")) return "TikTok";
    if (host.endsWith("instagram.com")) return "Instagram";
  } catch {
    // fall through
  }
  return "the original";
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function usePrefersReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
}

const overlayButton =
  "flex h-11 w-11 items-center justify-center rounded-pill bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-accent";

function PlayIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5v14l11-7z" fill="currentColor" />
    </svg>
  );
}

function MuteIcon({ muted }: { muted: boolean }) {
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
      <path d="M11 5 6 9H2v6h4l5 4V5z" />
      {muted ? (
        <>
          <path d="m23 9-6 6" />
          <path d="m17 9 6 6" />
        </>
      ) : (
        <>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </>
      )}
    </svg>
  );
}

function ExternalIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
    </svg>
  );
}

function LinkOnlyReel({
  reel,
  className,
}: Pick<ReelPlayerProps, "reel" | "className">) {
  const label = sourceLabel(reel.sourceUrl);
  return (
    <div
      className={`relative aspect-[9/16] overflow-hidden rounded-xl bg-surface ${className ?? ""}`}
    >
      {reel.posterUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- storage host isn't configured for next/image
        <img
          src={reel.posterUrl}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-br from-surface via-bg to-surface"
        />
      )}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/40 p-6 text-center">
        <p className="line-clamp-3 font-display text-lg font-bold text-white">
          {reel.title}
        </p>
        {reel.sourceUrl && (
          <a
            href={reel.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center gap-2 rounded-pill bg-accent px-5 text-sm font-bold text-on-accent"
          >
            Watch on {label}
            <ExternalIcon />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
    </div>
  );
}

export function ReelPlayer(props: ReelPlayerProps) {
  if (!props.reel.videoUrl) {
    return <LinkOnlyReel reel={props.reel} className={props.className} />;
  }
  return <VideoReel {...props} />;
}

function VideoReel({
  reel,
  autoPlayInView = true,
  onFirstPlay,
  className,
}: ReelPlayerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const firedRef = useRef(false);
  const userPausedRef = useRef(false);
  const inViewRef = useRef(false);
  const resumeAfterSwapRef = useRef(false);

  const reducedMotion = usePrefersReducedMotion();
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(reel.durationS ?? 0);
  const [showBefore, setShowBefore] = useState(false);

  const canCompare = Boolean(reel.before?.videoUrl);
  const src =
    showBefore && reel.before?.videoUrl
      ? reel.before.videoUrl
      : (reel.videoUrl as string);
  const poster =
    (showBefore ? reel.before?.posterUrl : reel.posterUrl) ?? undefined;
  const autoPlay = autoPlayInView && !reducedMotion;

  const play = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.play().catch(() => {
      // autoplay blocked or source failed: the play button stays visible
    });
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      userPausedRef.current = false;
      play();
    } else {
      userPausedRef.current = true;
      v.pause();
    }
  }, [play]);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) ? v.duration : Infinity;
    v.currentTime = Math.min(max, Math.max(0, v.currentTime + delta));
  }, []);

  // Keep the element's muted property in sync (React doesn't reflect `muted` reliably).
  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, src]);

  // Play when >= 60% visible, pause when it scrolls away. Only visible players play.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        const visible = entry.intersectionRatio >= 0.6;
        inViewRef.current = visible;
        const v = videoRef.current;
        if (!v) return;
        if (visible) {
          if (autoPlay && !userPausedRef.current) play();
        } else if (!v.paused) {
          v.pause();
        }
      },
      { threshold: [0, 0.6, 1] },
    );
    io.observe(root);
    return () => io.disconnect();
  }, [autoPlay, play]);

  function switchSource(before: boolean) {
    if (before === showBefore) return;
    const v = videoRef.current;
    resumeAfterSwapRef.current = Boolean(v && !v.paused);
    setTime(0);
    setShowBefore(before);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) {
      return;
    }
    switch (e.key) {
      case " ":
      case "k":
      case "K":
        togglePlay();
        break;
      case "m":
      case "M":
        setMuted((m) => !m);
        break;
      case "ArrowLeft":
        seekBy(-5);
        break;
      case "ArrowRight":
        seekBy(5);
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  const progressMax = duration > 0 ? duration : 1;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="group"
      aria-roledescription="video player"
      aria-label={`${reel.title}. Space or K to play or pause, M to mute, arrow keys to seek.`}
      onKeyDown={onKeyDown}
      className={`group relative aspect-[9/16] overflow-hidden rounded-xl bg-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${className ?? ""}`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => {
          setPlaying(true);
          if (!firedRef.current) {
            firedRef.current = true;
            onFirstPlay?.(reel.id);
          }
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          v.muted = muted;
          if (Number.isFinite(v.duration)) setDuration(v.duration);
          if (resumeAfterSwapRef.current) {
            resumeAfterSwapRef.current = false;
            play();
          } else if (inViewRef.current && autoPlay && !userPausedRef.current) {
            play();
          }
        }}
        className="h-full w-full cursor-pointer object-cover"
      />

      {!playing && (
        <button
          type="button"
          onClick={togglePlay}
          aria-label={`Play ${reel.title}`}
          className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-pill bg-black/45 text-white backdrop-blur-sm transition hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-accent"
        >
          <PlayIcon size={30} />
        </button>
      )}

      {canCompare && (
        <div
          role="group"
          aria-label="Compare before and after"
          className="absolute top-3 left-1/2 flex -translate-x-1/2 rounded-pill bg-black/45 p-1 text-xs font-semibold backdrop-blur-sm"
        >
          {(
            [
              ["Before", true],
              ["After", false],
            ] as const
          ).map(([label, before]) => (
            <button
              key={label}
              type="button"
              aria-pressed={showBefore === before}
              onClick={() => switchSource(before)}
              className={`min-h-8 rounded-pill px-4 transition ${
                showBefore === before
                  ? "bg-accent text-on-accent"
                  : "text-white hover:bg-white/10"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => setMuted((m) => !m)}
        aria-label="Mute"
        aria-pressed={muted}
        title={muted ? "Unmute (M)" : "Mute (M)"}
        className={`absolute right-3 bottom-5 ${overlayButton}`}
      >
        <MuteIcon muted={muted} />
      </button>

      <input
        type="range"
        min={0}
        max={progressMax}
        step="any"
        value={Math.min(time, progressMax)}
        onChange={(e) => {
          const v = videoRef.current;
          const t = Number(e.currentTarget.value);
          if (v) v.currentTime = t;
          setTime(t);
        }}
        aria-label="Seek"
        aria-valuetext={`${formatDuration(time)} of ${formatDuration(duration)}`}
        style={{
          background: `linear-gradient(to right, var(--color-accent) ${
            (Math.min(time, progressMax) / progressMax) * 100
          }%, rgba(255,255,255,0.25) 0)`,
        }}
        className="absolute right-0 bottom-0 left-0 h-1 cursor-pointer appearance-none bg-transparent transition-[height] hover:h-2 focus-visible:h-2 focus-visible:outline-none [&::-moz-range-thumb]:h-0 [&::-moz-range-thumb]:w-0 [&::-moz-range-thumb]:border-0 [&::-webkit-slider-thumb]:h-0 [&::-webkit-slider-thumb]:w-0 [&::-webkit-slider-thumb]:appearance-none"
      />
    </div>
  );
}
