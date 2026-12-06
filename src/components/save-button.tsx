"use client";

import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { saveEditor, unsaveEditor } from "@/app/saved/actions";

export type SaveButtonProps = {
  editorId: string;
  initialSaved: boolean;
  signedIn: boolean;
  variant?: "icon" | "pill";
};

export function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20.5s-7.5-4.6-9.3-9.4C1.5 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.4 0 5.5 3.4 4.3 6.6-1.8 4.8-9.3 9.4-9.3 9.4z" />
    </svg>
  );
}

export function loginHref(): string {
  const here = `${window.location.pathname}${window.location.search}`;
  return `/login?next=${encodeURIComponent(here)}`;
}

export function SaveButton({
  editorId,
  initialSaved,
  signedIn,
  variant = "icon",
}: SaveButtonProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [optimisticSaved, setOptimisticSaved] = useOptimistic(saved);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    if (!signedIn) {
      router.push(loginHref());
      return;
    }
    const next = !optimisticSaved;
    setError(null);
    startTransition(async () => {
      setOptimisticSaved(next);
      const result = next
        ? await saveEditor(editorId)
        : await unsaveEditor(editorId);
      if (result.ok) {
        setSaved(next);
      } else {
        setError(result.error);
      }
    });
  }

  const label = optimisticSaved ? "Remove from saved" : "Save creator";

  if (variant === "pill") {
    return (
      <span className="inline-flex flex-col items-start gap-1">
        <button
          type="button"
          onClick={toggle}
          aria-pressed={optimisticSaved}
          aria-busy={pending}
          className={`inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-sm font-semibold transition-colors ${
            optimisticSaved
              ? "border-accent text-accent"
              : "border-border text-text hover:border-text-muted"
          }`}
        >
          <HeartIcon filled={optimisticSaved} />
          {optimisticSaved ? "Saved" : "Save"}
        </button>
        {error && (
          <span role="alert" className="text-xs text-danger">
            {error}
          </span>
        )}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={optimisticSaved}
      aria-label={label}
      aria-busy={pending}
      title={error ?? label}
      className={`flex h-11 w-11 items-center justify-center rounded-pill border backdrop-blur transition-colors ${
        optimisticSaved
          ? "border-accent bg-accent text-on-accent"
          : "border-white/15 bg-black/45 text-white hover:bg-black/65"
      } ${error ? "ring-2 ring-danger" : ""}`}
    >
      <HeartIcon filled={optimisticSaved} />
    </button>
  );
}
