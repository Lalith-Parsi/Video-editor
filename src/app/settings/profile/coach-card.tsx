"use client";

import { useState, useTransition } from "react";
import type { CoachSuggestions } from "@/lib/ai/features/profile-coach-rules";
import {
  applyCoachSuggestion,
  runProfileCoach,
  type CoachCurrent,
} from "./actions";

type Field = "headline" | "bio" | "niches" | "styles" | "tools";

const LABELS: Record<Field, string> = {
  headline: "Headline",
  bio: "Bio",
  niches: "Niches",
  styles: "Styles",
  tools: "Tools",
};

const buttonClass =
  "inline-flex min-h-10 items-center justify-center rounded-pill border border-border px-4 text-sm font-semibold hover:border-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

function Tags({ tags, empty }: { tags: string[]; empty: string }) {
  if (tags.length === 0)
    return <span className="text-sm text-text-muted">{empty}</span>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tags.map((t) => (
        <li
          key={t}
          className="rounded-pill border border-border px-2.5 py-0.5 text-xs"
        >
          {t}
        </li>
      ))}
    </ul>
  );
}

export function CoachCard({
  aiAvailable,
  initial,
  current: initialCurrent,
}: {
  aiAvailable: boolean;
  /** Rule-based suggestions rendered on the server. */
  initial: CoachSuggestions;
  current: CoachCurrent;
}) {
  const [suggestions, setSuggestions] = useState(initial);
  const [source, setSource] = useState<"claude" | "rules">("rules");
  const [current, setCurrent] = useState(initialCurrent);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [savingField, setSavingField] = useState<Field | null>(null);
  const [coaching, startCoaching] = useTransition();
  const [, startSaving] = useTransition();

  function improve() {
    setError(null);
    setSaved(null);
    startCoaching(async () => {
      const r = await runProfileCoach();
      if (!r.ok) return setError(r.error);
      setSuggestions(r.suggestions);
      setSource(r.source);
      setCurrent(r.current);
      if (r.source === "rules")
        setError(
          "AI suggestions aren't available right now. Showing basic suggestions.",
        );
    });
  }

  function use(field: Field) {
    const value = suggestions[field];
    if (!value || (Array.isArray(value) && value.length === 0)) return;
    setError(null);
    setSaved(null);
    setSavingField(field);
    startSaving(async () => {
      const r = await applyCoachSuggestion(
        field === "headline" || field === "bio"
          ? { field, value: value as string }
          : { field, value: value as string[] },
      );
      setSavingField(null);
      if (!r.ok) return setError(r.error);
      setCurrent(r.current);
      setSuggestions((s) => ({
        ...s,
        [field]: field === "headline" || field === "bio" ? null : [],
      }));
      setSaved(`${LABELS[field]} saved.`);
    });
  }

  const textFields = (["headline", "bio"] as const).filter(
    (f) => suggestions[f],
  );
  const tagFields = (["niches", "styles", "tools"] as const).filter(
    (f) => suggestions[f].length > 0,
  );
  const nothing =
    textFields.length === 0 &&
    tagFields.length === 0 &&
    suggestions.tips.length === 0;

  return (
    <section
      aria-labelledby="coach-heading"
      className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="coach-heading" className="font-display text-lg font-bold">
            Improve my profile
          </h2>
          <p className="text-sm text-text-muted">
            {source === "claude"
              ? "AI suggestions based on your profile and reels. Nothing changes until you choose “Use this”."
              : "Suggestions based on your reels and disciplines. Nothing changes until you choose “Use this”."}
          </p>
        </div>
        {aiAvailable && (
          <button
            type="button"
            onClick={improve}
            disabled={coaching}
            className="inline-flex min-h-10 items-center justify-center rounded-pill bg-accent px-5 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {coaching
              ? "Thinking…"
              : source === "claude"
                ? "Try again"
                : "Get AI suggestions"}
          </button>
        )}
      </div>

      <p className="text-xs font-semibold tracking-wide text-text-muted uppercase">
        {source === "claude" ? "AI suggestions" : "Suggestions"}
      </p>

      {nothing && (
        <p className="text-sm text-text-muted">
          Nothing to suggest right now. Your profile covers the basics.
        </p>
      )}

      {textFields.map((field) => (
        <div
          key={field}
          className="flex flex-col gap-2 border-t border-border pt-4"
        >
          <h3 className="text-sm font-semibold">{LABELS[field]}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs text-text-muted">Current</span>
              <p className="text-sm whitespace-pre-line text-text-muted">
                {current[field] || "(empty)"}
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs text-text-muted">Suggested</span>
              <p className="text-sm whitespace-pre-line">
                {suggestions[field]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => use(field)}
            disabled={savingField !== null}
            className={`${buttonClass} w-fit`}
          >
            {savingField === field ? "Saving…" : "Use this"}
          </button>
        </div>
      ))}

      {tagFields.map((field) => (
        <div
          key={field}
          className="flex flex-col gap-2 border-t border-border pt-4"
        >
          <h3 className="text-sm font-semibold">{LABELS[field]}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-text-muted">Current</span>
              <Tags tags={current[field]} empty="(none)" />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-text-muted">Suggested to add</span>
              <Tags tags={suggestions[field]} empty="(none)" />
            </div>
          </div>
          <button
            type="button"
            onClick={() => use(field)}
            disabled={savingField !== null}
            className={`${buttonClass} w-fit`}
          >
            {savingField === field ? "Saving…" : "Use this"}
          </button>
        </div>
      ))}

      {suggestions.tips.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold">Tips</h3>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-text-muted">
            {suggestions.tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <p role="status" aria-live="polite" className="text-sm text-success">
        {saved ?? ""}
      </p>
    </section>
  );
}
