"use client";

import { useId, type ChangeEvent } from "react";
import type { Brief } from "@/lib/ai/features/brief-writer";

/** Editable copy of an AI brief; list fields are one item per line. */
export type BriefDraft = {
  title: string;
  goal: string;
  deliverables: string;
  formatAndLength: string;
  styleReferences: string;
  questions: string;
  budgetMin: string;
  budgetMax: string;
  budgetNote: string;
  deadline: string;
};

export function toDraft(b: Brief): BriefDraft {
  return {
    title: b.title,
    goal: b.goal,
    deliverables: b.deliverables.join("\n"),
    formatAndLength: b.formatAndLength,
    styleReferences: b.styleReferences.join("\n"),
    questions: b.questionsForCreator.join("\n"),
    budgetMin: b.budgetSuggestion ? String(b.budgetSuggestion.minUsd) : "",
    budgetMax: b.budgetSuggestion ? String(b.budgetSuggestion.maxUsd) : "",
    budgetNote: b.budgetSuggestion?.note ?? "",
    deadline: b.deadlineSuggestion ?? "",
  };
}

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

/** The brief text that goes into the message field. */
export function composeBrief(
  d: BriefDraft,
  { includeDeliverables }: { includeDeliverables: boolean },
): string {
  const parts: string[] = [];
  if (d.goal.trim()) parts.push(d.goal.trim());
  const deliverables = lines(d.deliverables);
  if (includeDeliverables && deliverables.length)
    parts.push(
      `Deliverables:\n${deliverables.map((l) => `- ${l}`).join("\n")}`,
    );
  if (d.formatAndLength.trim())
    parts.push(`Format and length: ${d.formatAndLength.trim()}`);
  const refs = lines(d.styleReferences);
  if (refs.length)
    parts.push(
      `Style and references:\n${refs.map((l) => `- ${l}`).join("\n")}`,
    );
  const qs = lines(d.questions);
  if (qs.length)
    parts.push(`Still to confirm:\n${qs.map((l) => `- ${l}`).join("\n")}`);
  return parts.join("\n\n").slice(0, 4000);
}

/** Scope text for the agency form: title plus deliverables. */
export function composeScope(d: BriefDraft): string {
  const deliverables = lines(d.deliverables);
  return [
    d.title.trim(),
    deliverables.length ? deliverables.map((l) => `- ${l}`).join("\n") : "",
  ]
    .filter(Boolean)
    .join("\n")
    .slice(0, 4000);
}

export function BriefPreview({
  draft,
  onChange,
  onUse,
  onDiscard,
  creatorFirstName,
  isAgency,
}: {
  draft: BriefDraft;
  onChange: (d: BriefDraft) => void;
  onUse: () => void;
  onDiscard: () => void;
  creatorFirstName: string;
  isAgency: boolean;
}) {
  const uid = useId();
  const input =
    "w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none";
  const set =
    (k: keyof BriefDraft) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange({ ...draft, [k]: e.target.value });

  const field = (
    k: keyof BriefDraft,
    label: string,
    opts: { rows?: number; hint?: string; placeholder?: string } = {},
  ) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${uid}-${k}`} className="text-xs font-semibold">
        {label}
        {opts.hint && (
          <span className="font-normal text-text-muted"> ({opts.hint})</span>
        )}
      </label>
      {opts.rows ? (
        <textarea
          id={`${uid}-${k}`}
          rows={opts.rows}
          value={draft[k]}
          onChange={set(k)}
          placeholder={opts.placeholder}
          className={`${input} resize-y`}
        />
      ) : (
        <input
          id={`${uid}-${k}`}
          value={draft[k]}
          onChange={set(k)}
          placeholder={opts.placeholder}
          className={input}
        />
      )}
    </div>
  );

  return (
    <section
      aria-label="Suggested brief"
      className="flex flex-col gap-3 rounded-lg border border-accent/40 bg-bg p-4"
    >
      <div className="flex flex-col gap-0.5">
        <p className="text-sm font-semibold">Suggested brief</p>
        <p className="text-xs text-text-muted">
          Based only on what you wrote. Edit anything, then press Use this to
          fill the form. Nothing is sent yet.
        </p>
      </div>
      {field("title", isAgency ? "Project" : "Project summary")}
      {field("goal", "Goal", { rows: 2 })}
      {field("deliverables", "Deliverables", { rows: 3, hint: "one per line" })}
      {field("formatAndLength", "Format and length", {
        placeholder: "e.g. 9:16, 30–45 s, TikTok",
      })}
      {field("styleReferences", "Style and references", {
        rows: 2,
        hint: "one per line",
      })}
      <div className="grid grid-cols-2 gap-3">
        {field("budgetMin", isAgency ? "Budget min (USD)" : "Budget (USD)")}
        {isAgency
          ? field("budgetMax", "Budget max (USD)")
          : field("deadline", "Deadline", { placeholder: "YYYY-MM-DD" })}
      </div>
      {draft.budgetNote && (
        <p className="-mt-1 text-xs text-text-muted">{draft.budgetNote}</p>
      )}
      {isAgency && field("deadline", "Timeline")}
      {field("questions", `${creatorFirstName} may ask`, {
        rows: 3,
        hint: "answer these in the brief, or delete them",
      })}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onDiscard}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border px-4 text-sm font-semibold hover:border-text-muted"
        >
          Discard
        </button>
        <button
          type="button"
          onClick={onUse}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-accent px-4 text-sm font-bold text-on-accent hover:brightness-110"
        >
          Use this
        </button>
      </div>
    </section>
  );
}
