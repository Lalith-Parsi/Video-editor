"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState, type FormEvent } from "react";
import { z } from "zod";
import { formatDuration } from "@/components/reel-player";
import {
  disciplineLabel,
  suggestionsFor,
  type DisciplineSlug,
} from "@/lib/disciplines";
import { REEL_LIMITS, videoStorage } from "@/lib/media/video-storage";
import { createClient } from "@/lib/supabase/client";
import { createReel } from "../actions";
import {
  isAllowedReelLink,
  reelMetaSchema,
  type CreateReelField,
} from "../schema";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

type Errors = Partial<Record<CreateReelField | "form", string>>;
type Status = "idle" | "uploading" | "saving";
type Picked = {
  file: File;
  durationS: number;
  poster: Blob | null;
  previewUrl: string;
};

const MIME_BY_EXT: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

/** Browsers sometimes leave File.type empty (often for .mov); fall back to the extension. */
function withMime(file: File): File {
  if (file.type) return file;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const type = MIME_BY_EXT[ext];
  return type ? new File([file], file.name, { type }) : file;
}

/** Reads duration from metadata and grabs a JPEG poster frame at ~1 s (null if that fails). */
function inspectVideo(
  url: string,
): Promise<{ durationS: number; poster: Blob | null }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    let durationS = 0;
    let settled = false;

    const finish = (poster: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve({ durationS, poster });
    };
    const timer = setTimeout(() => {
      if (durationS > 0) finish(null);
      else {
        settled = true;
        reject(new Error("timeout"));
      }
    }, 15000);

    video.addEventListener("error", () => {
      if (durationS > 0) finish(null);
      else if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error("unreadable"));
      }
    });
    video.addEventListener("loadedmetadata", () => {
      durationS = video.duration;
      if (!Number.isFinite(durationS) || durationS <= 0) {
        settled = true;
        clearTimeout(timer);
        reject(new Error("no duration"));
        return;
      }
      video.currentTime = Math.min(1, durationS / 2);
    });
    video.addEventListener("seeked", () => {
      try {
        const scale = Math.min(1, 1080 / Math.max(video.videoWidth, 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx || !canvas.width || !canvas.height) return finish(null);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.8);
      } catch {
        finish(null);
      }
    });
    video.src = url;
  });
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-danger">
      {message}
    </p>
  );
}

export function UploadForm({
  userId,
  used,
  limit,
  disciplines,
}: {
  userId: string;
  used: number;
  limit: number;
  /** The creator's disciplines, primary first. */
  disciplines: DisciplineSlug[];
}) {
  const router = useRouter();
  const uid = useId();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [reading, setReading] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [discipline, setDiscipline] = useState<DisciplineSlug>(disciplines[0]);
  const nicheSuggestions = suggestionsFor([discipline], "niches");
  const styleSuggestions = suggestionsFor([discipline], "styles");

  const atLimit = used >= limit;
  const busy = status !== "idle";
  const id = (name: string) => `${uid}-${name}`;

  // Release the preview object URL when it changes or the form unmounts.
  useEffect(() => {
    const url = picked?.previewUrl;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [picked?.previewUrl]);

  async function onFileChange(input: HTMLInputElement) {
    const raw = input.files?.[0];
    setPicked(null);
    setErrors((e) => ({ ...e, video: undefined, form: undefined }));
    if (!raw) return;

    const file = withMime(raw);
    if (
      !(REEL_LIMITS.videoMimeTypes as readonly string[]).includes(file.type)
    ) {
      input.value = "";
      setErrors((e) => ({ ...e, video: "Use an MP4, WebM or MOV file." }));
      return;
    }
    if (file.size > REEL_LIMITS.maxBytes) {
      input.value = "";
      setErrors((e) => ({
        ...e,
        video: "That file is over 100 MB. Export a smaller version.",
      }));
      return;
    }

    const url = URL.createObjectURL(file);
    setReading(true);
    try {
      const { durationS, poster } = await inspectVideo(url);
      if (durationS > REEL_LIMITS.freeMaxDurationS + 0.05) {
        URL.revokeObjectURL(url);
        input.value = "";
        setErrors((e) => ({
          ...e,
          video: `This video is ${formatDuration(durationS)} long. Free plan reels can be at most ${REEL_LIMITS.freeMaxDurationS} seconds. Trim it and try again.`,
        }));
        return;
      }
      setPicked({
        file,
        durationS: Math.min(durationS, REEL_LIMITS.freeMaxDurationS),
        poster,
        previewUrl: url,
      });
    } catch {
      URL.revokeObjectURL(url);
      input.value = "";
      setErrors((e) => ({
        ...e,
        video:
          "We couldn't read this video in your browser. Try exporting it as an MP4 (H.264).",
      }));
    } finally {
      setReading(false);
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || atLimit) return;
    const form = new FormData(event.currentTarget);
    const text = (k: string) => {
      const v = form.get(k);
      return typeof v === "string" ? v : "";
    };

    const next: Errors = {};
    const meta = reelMetaSchema.safeParse({
      title: text("title"),
      niche: text("niche"),
      style: text("style"),
      format: text("format"),
      discipline,
    });
    if (!meta.success) {
      const fe = z.flattenError(meta.error).fieldErrors;
      for (const [k, v] of Object.entries(fe)) {
        if (v?.[0]) next[k as CreateReelField] = v[0];
      }
    }
    const sourceUrl = text("sourceUrl").trim();
    if (mode === "file" && !picked) next.video = "Choose a video to upload.";
    if (mode === "link" && !isAllowedReelLink(sourceUrl)) {
      next.sourceUrl = sourceUrl
        ? "Use an https link from YouTube, TikTok or Instagram."
        : "Paste a link to your reel.";
    }
    setErrors(next);
    if (Object.keys(next).length > 0 || !meta.success) return;

    let storagePath: string | null = null;
    let posterPath: string | null = null;

    if (mode === "file" && picked) {
      setStatus("uploading");
      const supabase = createClient();
      const video = await videoStorage.upload(
        supabase,
        userId,
        picked.file,
        "video",
      );
      if ("error" in video) {
        setStatus("idle");
        setErrors({
          form: "Upload failed. Check your connection and try again.",
        });
        return;
      }
      storagePath = video.path;
      if (picked.poster) {
        const poster = await videoStorage.upload(
          supabase,
          userId,
          picked.poster,
          "poster",
        );
        if ("path" in poster) posterPath = poster.path;
      }
    }

    setStatus("saving");
    const result = await createReel({
      title: text("title"),
      niche: text("niche"),
      style: text("style"),
      format: (text("format") || "short") as "short" | "long",
      discipline,
      storagePath,
      posterPath,
      durationS: mode === "file" && picked ? picked.durationS : null,
      sourceUrl: mode === "link" ? sourceUrl : null,
    });

    if (!result.ok) {
      setStatus("idle");
      setErrors(result.errors);
      return;
    }
    router.push("/studio/reels");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      <p
        className={`rounded-md border px-4 py-3 text-sm ${
          atLimit
            ? "border-danger/50 text-danger"
            : "border-border text-text-muted"
        }`}
      >
        <strong className="text-text">
          {used} of {limit}
        </strong>{" "}
        reels used on the free plan.
        {atLimit && " Delete a reel to upload another."}
      </p>

      <fieldset disabled={atLimit || busy} className="flex flex-col gap-8">
        <div className="flex flex-col gap-3">
          <span className="text-sm font-semibold" id={id("source-label")}>
            Video
          </span>
          <div
            role="radiogroup"
            aria-labelledby={id("source-label")}
            className="flex w-fit rounded-pill border border-border p-1 text-sm font-semibold"
          >
            {(
              [
                ["file", "Upload a file"],
                ["link", "Paste a link"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mode === value}
                onClick={() => {
                  setMode(value);
                  setErrors((e) => ({
                    ...e,
                    video: undefined,
                    sourceUrl: undefined,
                  }));
                }}
                className={`min-h-10 rounded-pill px-5 transition ${
                  mode === value
                    ? "bg-accent text-on-accent"
                    : "text-text-muted hover:text-text"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "file" ? (
            <div className="flex flex-col gap-3">
              <label
                htmlFor={id("video")}
                className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-surface/60 px-4 py-6 text-center hover:border-text-muted"
              >
                <span className="font-semibold">
                  {picked ? picked.file.name : "Choose a video"}
                </span>
                <span className="text-xs text-text-muted">
                  {reading
                    ? "Reading video…"
                    : picked
                      ? `${formatDuration(picked.durationS)} · ${(picked.file.size / 1024 / 1024).toFixed(1)} MB`
                      : `MP4, WebM or MOV · up to ${REEL_LIMITS.freeMaxDurationS} s · 100 MB max`}
                </span>
              </label>
              <input
                id={id("video")}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                className="sr-only"
                aria-invalid={Boolean(errors.video)}
                aria-describedby={errors.video ? id("video-error") : undefined}
                onChange={(e) => onFileChange(e.currentTarget)}
              />
              {picked && (
                <video
                  src={picked.previewUrl}
                  muted
                  playsInline
                  controls
                  className="aspect-[9/16] w-40 rounded-md bg-black object-cover"
                />
              )}
              <FieldError id={id("video-error")} message={errors.video} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <label htmlFor={id("sourceUrl")} className="sr-only">
                Link to your reel
              </label>
              <input
                id={id("sourceUrl")}
                name="sourceUrl"
                type="url"
                inputMode="url"
                placeholder="https://www.youtube.com/shorts/…"
                className={inputClass}
                aria-invalid={Boolean(errors.sourceUrl)}
                aria-describedby={`${id("sourceUrl-hint")}${errors.sourceUrl ? ` ${id("sourceUrl-error")}` : ""}`}
              />
              <p id={id("sourceUrl-hint")} className="text-xs text-text-muted">
                YouTube, TikTok or Instagram. We link to it; we never download
                it.
              </p>
              <FieldError
                id={id("sourceUrl-error")}
                message={errors.sourceUrl}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={id("title")} className="text-sm font-semibold">
            Title
          </label>
          <input
            id={id("title")}
            name="title"
            maxLength={100}
            required
            placeholder="Podcast clip with animated captions"
            className={inputClass}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? id("title-error") : undefined}
          />
          <FieldError id={id("title-error")} message={errors.title} />
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor={id("discipline")} className="text-sm font-semibold">
            What does this reel show?
          </label>
          <select
            id={id("discipline")}
            name="discipline"
            value={discipline}
            onChange={(e) =>
              setDiscipline(e.currentTarget.value as DisciplineSlug)
            }
            className={`${inputClass} cursor-pointer`}
            aria-invalid={Boolean(errors.discipline)}
            aria-describedby={
              errors.discipline ? id("discipline-error") : undefined
            }
          >
            {disciplines.map((d) => (
              <option key={d} value={d}>
                {disciplineLabel(d)}
              </option>
            ))}
          </select>
          <FieldError id={id("discipline-error")} message={errors.discipline} />
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <label htmlFor={id("niche")} className="text-sm font-semibold">
              Niche{" "}
              <span className="font-normal text-text-muted">(optional)</span>
            </label>
            <input
              id={id("niche")}
              name="niche"
              maxLength={40}
              placeholder={nicheSuggestions[0] ?? "Gaming"}
              list={id("niche-options")}
              autoComplete="off"
              className={inputClass}
              aria-invalid={Boolean(errors.niche)}
              aria-describedby={errors.niche ? id("niche-error") : undefined}
            />
            <datalist id={id("niche-options")}>
              {nicheSuggestions.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <FieldError id={id("niche-error")} message={errors.niche} />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={id("style")} className="text-sm font-semibold">
              Style{" "}
              <span className="font-normal text-text-muted">(optional)</span>
            </label>
            <input
              id={id("style")}
              name="style"
              maxLength={40}
              placeholder={styleSuggestions[0] ?? "Fast cuts"}
              list={id("style-options")}
              autoComplete="off"
              className={inputClass}
              aria-invalid={Boolean(errors.style)}
              aria-describedby={errors.style ? id("style-error") : undefined}
            />
            <datalist id={id("style-options")}>
              {styleSuggestions.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <FieldError id={id("style-error")} message={errors.style} />
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Format</legend>
          <div className="flex gap-3">
            {(
              [
                ["short", "Short form (vertical)"],
                ["long", "Long form"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border border-border px-4 text-sm has-[:checked]:border-accent has-[:checked]:text-accent"
              >
                <input
                  type="radio"
                  name="format"
                  value={value}
                  defaultChecked={value === "short"}
                  className="accent-[var(--color-accent)]"
                />
                {label}
              </label>
            ))}
          </div>
          <FieldError id={id("format-error")} message={errors.format} />
        </fieldset>
      </fieldset>

      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      )}

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={atLimit || busy || reading}
          className="min-h-12 rounded-lg bg-accent px-7 font-bold text-on-accent disabled:opacity-60"
        >
          {status === "uploading"
            ? "Uploading…"
            : status === "saving"
              ? "Saving…"
              : "Publish reel"}
        </button>
        <Link
          href="/studio/reels"
          className="text-sm text-text-muted hover:text-text"
        >
          Cancel
        </Link>
      </div>
      <p aria-live="polite" className="sr-only">
        {status === "uploading"
          ? "Uploading your video"
          : status === "saving"
            ? "Saving your reel"
            : ""}
      </p>
    </form>
  );
}
