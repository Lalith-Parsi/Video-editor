"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { saveAvatar } from "@/app/settings/profile/actions";
import { Avatar } from "@/components/avatar";
import { createClient } from "@/lib/supabase/client";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const OUTPUT_SIZE = 512;

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Center-crops to a square and re-encodes (webp, or jpeg where webp encoding isn't supported). */
async function cropToSquare(
  file: File,
): Promise<{ blob: Blob; ext: "webp" | "jpg" }> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const out = Math.min(OUTPUT_SIZE, side);

    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not supported");
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);

    const webp = await canvasToBlob(canvas, "image/webp", 0.9);
    if (webp && webp.type === "image/webp") return { blob: webp, ext: "webp" };
    const jpeg = await canvasToBlob(canvas, "image/jpeg", 0.9);
    if (!jpeg) throw new Error("Couldn't encode image");
    return { blob: jpeg, ext: "jpg" };
  } finally {
    bitmap.close();
  }
}

export function AvatarUpload({
  userId,
  name,
  fallback,
  avatarUrl,
  size = 96,
}: {
  userId: string;
  name: string | null;
  fallback: string;
  /** Raw profiles.avatar_url: a storage path in "avatars" or an absolute URL. */
  avatarUrl: string | null;
  size?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const errorId = useId();
  const statusId = useId();
  const [saved, setSaved] = useState<string | null>(avatarUrl);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string>("");
  const [pending, startTransition] = useTransition();

  // Release preview object URLs when replaced or unmounted.
  useEffect(() => {
    if (!preview) return;
    return () => URL.revokeObjectURL(preview);
  }, [preview]);

  const shown = preview ?? saved;

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;

    setError(null);
    setStatus("");
    if (!ACCEPTED.includes(file.type)) {
      setError("Use a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("That image is over 5 MB. Choose a smaller one.");
      return;
    }

    startTransition(async () => {
      let cropped: { blob: Blob; ext: "webp" | "jpg" };
      try {
        cropped = await cropToSquare(file);
      } catch {
        setError("We couldn't read that image. Try a different file.");
        return;
      }
      setPreview(URL.createObjectURL(cropped.blob));
      setStatus("Uploading photo…");

      const path = `${userId}/avatar-${crypto.randomUUID()}.${cropped.ext}`;
      const supabase = createClient();
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, cropped.blob, {
          contentType: cropped.blob.type,
          cacheControl: "31536000",
          upsert: false,
        });
      if (uploadError) {
        setPreview(null);
        setStatus("");
        setError("Upload failed. Check your connection and try again.");
        return;
      }

      const result = await saveAvatar(path);
      if (!result.ok) {
        await supabase.storage.from("avatars").remove([path]);
        setPreview(null);
        setStatus("");
        setError(result.error);
        return;
      }
      setSaved(result.avatarUrl);
      setPreview(null);
      setStatus("Photo updated.");
    });
  }

  function onRemove() {
    setError(null);
    setStatus("");
    startTransition(async () => {
      const result = await saveAvatar(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(null);
      setPreview(null);
      setStatus("Photo removed.");
    });
  }

  const buttonClass =
    "inline-flex min-h-11 items-center justify-center rounded-pill px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

  return (
    <div className="flex items-center gap-5" aria-busy={pending}>
      <div className={pending ? "animate-pulse" : undefined}>
        <Avatar name={name} fallback={fallback} url={shown} size={size} />
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onFileChange}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={pending}
            aria-describedby={error ? errorId : `${errorId}-hint`}
            className={`${buttonClass} bg-accent text-on-accent`}
          >
            {pending ? "Saving…" : saved ? "Change photo" : "Upload photo"}
          </button>
          {saved && (
            <button
              type="button"
              onClick={onRemove}
              disabled={pending}
              className={`${buttonClass} border border-border text-text hover:border-text-muted`}
            >
              Remove photo
            </button>
          )}
        </div>
        <p id={`${errorId}-hint`} className="text-xs text-text-muted">
          JPG, PNG or WebP, up to 5 MB. We crop it to a square.
        </p>
        {error && (
          <p id={errorId} role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <p
          id={statusId}
          role="status"
          aria-live="polite"
          className="text-sm text-success empty:hidden"
        >
          {status}
        </p>
      </div>
    </div>
  );
}
