/**
 * Samples frames from a video with the ffmpeg CLI and dHashes them. No temp files: ffmpeg writes
 * the 9×8 grayscale frame straight to stdout. Returns null when ffmpeg is missing or the video
 * can't be read, so callers can skip fingerprinting quietly.
 */
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { DHASH_FRAME_BYTES, dhashFromGray, isLowDetail } from "./dhash.ts";

/** Where in the video to sample, as fractions of its duration. */
export const SAMPLE_POINTS = [0.1, 0.35, 0.6, 0.85] as const;

const TIMEOUT_MS = 30_000;

function run(
  cmd: string,
  args: string[],
  binary = false,
): Promise<{ stdout: Buffer; stderr: string } | null> {
  return new Promise((resolve) => {
    execFile(
      cmd,
      args,
      {
        encoding: "buffer",
        timeout: TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        // `ffmpeg -i` with no output exits non-zero but still prints what we need on stderr
        if (error && binary) return resolve(null);
        if (error && (error as NodeJS.ErrnoException).code === "ENOENT")
          return resolve(null);
        resolve({ stdout, stderr: stderr.toString("utf8") });
      },
    );
  });
}

let cached: Promise<string | null> | null = null;

/** Absolute or PATH name of a working ffmpeg, or null. Checks $FFMPEG_PATH, PATH, then Homebrew dirs. */
export function findFfmpeg(): Promise<string | null> {
  cached ??= (async () => {
    const candidates = [
      process.env.FFMPEG_PATH,
      "ffmpeg",
      "/opt/homebrew/bin/ffmpeg",
      "/usr/local/bin/ffmpeg",
    ].filter((c): c is string => !!c && (c === "ffmpeg" || existsSync(/*turbopackIgnore: true*/ c)));
    for (const c of candidates) {
      if (await run(c, ["-hide_banner", "-version"], true)) return c;
    }
    return null;
  })();
  return cached;
}

/** Duration in seconds, via ffprobe next to ffmpeg, else parsed from `ffmpeg -i` output. */
export async function videoDuration(
  ffmpeg: string,
  input: string,
): Promise<number | null> {
  const ffprobe =
    ffmpeg === "ffmpeg"
      ? "ffprobe"
      : path.join(path.dirname(ffmpeg), "ffprobe");
  const probe = await run(
    ffprobe,
    [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=nw=1:nk=1",
      input,
    ],
    true,
  );
  const fromProbe = probe
    ? Number.parseFloat(probe.stdout.toString("utf8"))
    : NaN;
  if (Number.isFinite(fromProbe) && fromProbe > 0) return fromProbe;

  const info = await run(ffmpeg, ["-hide_banner", "-i", input]);
  const m = info?.stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const secs = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return secs > 0 ? secs : null;
}

/** One 9×8 grayscale frame at `seconds`, as raw bytes, or null. */
async function grabFrame(ffmpeg: string, input: string, seconds: number) {
  const out = await run(
    ffmpeg,
    [
      "-v",
      "error",
      "-ss",
      seconds.toFixed(3),
      "-i",
      input,
      "-frames:v",
      "1",
      "-an",
      "-vf",
      "scale=9:8:flags=area,format=gray",
      "-f",
      "rawvideo",
      "pipe:1",
    ],
    true,
  );
  if (!out || out.stdout.length < DHASH_FRAME_BYTES) return null;
  return new Uint8Array(out.stdout.subarray(0, DHASH_FRAME_BYTES));
}

/**
 * dHashes of frames at 10/35/60/85% of the video (a local path or an http(s) URL).
 * Near-flat frames are left out. Null when ffmpeg isn't installed or no usable frame was read.
 */
export async function fingerprintVideo(
  input: string,
): Promise<string[] | null> {
  // only plain http(s) URLs or absolute file paths: no ffmpeg options or other protocols
  if (!/^https?:\/\//i.test(input) && !path.isAbsolute(input)) return null;
  const ffmpeg = await findFfmpeg();
  if (!ffmpeg) return null;
  const duration = await videoDuration(ffmpeg, input);
  if (!duration) return null;

  const hashes: string[] = [];
  for (const point of SAMPLE_POINTS) {
    const frame = await grabFrame(ffmpeg, input, duration * point);
    // skip black/white/solid frames: they'd match every other fade
    if (frame && !isLowDetail(frame)) hashes.push(dhashFromGray(frame));
  }
  return hashes.length > 0 ? hashes : null;
}
