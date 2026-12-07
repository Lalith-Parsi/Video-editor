"use client";

import { useId, useState, useTransition } from "react";
import { answerHireRequest, replyToHireRequest } from "./actions";
import { draftHireReply } from "./ai-actions";
import type { HireStatus } from "./request-ui";

type Intent = "accept" | "decline" | "clarify" | "proposal";

export type ReplyContext = {
  /** Hirer's first name, if known. */
  hirerFirstName: string | null;
  /** Package or first line of the agency scope. */
  projectTitle: string | null;
  /** Signs the templates. */
  myFirstName: string;
  isAgency: boolean;
  hasBudget: boolean;
  hasDeadline: boolean;
  hasFootage: boolean;
};

/** Rule-based starting points, used when Claude isn't configured. Only uses facts we have. */
function template(intent: Exclude<Intent, "proposal">, c: ReplyContext) {
  const hi = c.hirerFirstName ? `Hi ${c.hirerFirstName},` : "Hi,";
  const about = c.projectTitle ? ` for “${c.projectTitle}”` : "";
  const I = c.isAgency ? "we" : "I";
  const Cap = c.isAgency ? "We" : "I";
  const me = c.isAgency ? "us" : "me";
  const sign = c.myFirstName;
  if (intent === "accept") {
    return `${hi}\n\nThanks for the request${about}. ${Cap}'d be happy to take this on. ${Cap}'ll go through the brief${c.hasFootage ? " and your footage" : ""} and follow up with any questions before starting.\n\n${sign}`;
  }
  if (intent === "decline") {
    return `${hi}\n\nThanks for thinking of ${me}${about}. Unfortunately ${I} can't take this project on right now. ${Cap} hope you find a great fit, and feel free to reach out again in the future.\n\n${sign}`;
  }
  const questions = [
    "Which platform is this for, and how long should each video be?",
    !c.hasFootage && "Could you share the footage or any reference videos?",
    !c.hasDeadline && "When do you need it delivered?",
    !c.hasBudget && "What budget do you have in mind?",
  ].filter(Boolean) as string[];
  return `${hi}\n\nThanks for the request${about}. Before ${I} confirm, a few quick questions:\n\n${questions
    .map((q, i) => `${i + 1}. ${q}`)
    .join("\n")}\n\n${sign}`;
}

const AI_DRAFTS: { intent: Intent; label: string }[] = [
  { intent: "accept", label: "Accept" },
  { intent: "decline", label: "Decline" },
  { intent: "clarify", label: "Ask questions" },
  { intent: "proposal", label: "Proposal" },
];

const chip =
  "flex min-h-11 items-center rounded-pill border border-border px-4 text-sm font-semibold hover:border-text-muted disabled:opacity-60";

export function ReplyComposer({
  requestId,
  status,
  aiEnabled,
  context,
  existingReply,
}: {
  requestId: string;
  status: HireStatus;
  aiEnabled: boolean;
  context: ReplyContext;
  existingReply: string | null;
}) {
  const uid = useId();
  const [text, setText] = useState(existingReply ?? "");
  const [editing, setEditing] = useState(!existingReply);
  const [error, setError] = useState<string | null>(null);
  const [drafting, setDrafting] = useState<Intent | null>(null);
  const [pending, startTransition] = useTransition();

  if (status === "withdrawn") return null;

  if (!editing && existingReply) {
    return (
      <div className="flex flex-col items-start gap-2">
        <button type="button" onClick={() => setEditing(true)} className={chip}>
          Edit reply
        </button>
      </div>
    );
  }

  function fill(next: string) {
    if (
      text.trim() &&
      text.trim() !== next.trim() &&
      !window.confirm("Replace what you've written with this draft?")
    ) {
      return;
    }
    setText(next);
    document.getElementById(`${uid}-reply`)?.focus();
  }

  async function draft(intent: Intent) {
    setError(null);
    setDrafting(intent);
    const result = await draftHireReply(requestId, intent);
    setDrafting(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const { reply, proposal } = result.data;
    const block = proposal
      ? `\n\nProposal\nScope: ${proposal.scope}\nPrice: ${
          proposal.priceUsd != null
            ? `$${proposal.priceUsd.toLocaleString("en-US")}`
            : "to be agreed"
        }\nTimeline: ${proposal.timeline}`
      : "";
    fill(reply + block);
  }

  function send(decision?: "accepted" | "declined") {
    setError(null);
    startTransition(async () => {
      const result = text.trim()
        ? await replyToHireRequest(requestId, text, decision)
        : decision
          ? await answerHireRequest(requestId, decision)
          : { ok: false as const, error: "Write a reply first." };
      if (!result.ok) setError(result.error);
      else if (text.trim()) setEditing(false);
    });
  }

  const busy = pending || drafting !== null;
  const hasText = text.trim().length > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold" id={`${uid}-drafts`}>
          {aiEnabled ? "Draft a reply with AI" : "Start from a template"}
        </span>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-labelledby={`${uid}-drafts`}
        >
          {aiEnabled
            ? AI_DRAFTS.map(({ intent, label }) => (
                <button
                  key={intent}
                  type="button"
                  disabled={busy}
                  onClick={() => draft(intent)}
                  className={chip}
                >
                  {drafting === intent ? "Drafting…" : `Draft: ${label}`}
                </button>
              ))
            : (["accept", "decline", "clarify"] as const).map((intent) => (
                <button
                  key={intent}
                  type="button"
                  disabled={busy}
                  onClick={() => fill(template(intent, context))}
                  className={chip}
                >
                  Template:{" "}
                  {intent === "clarify"
                    ? "Ask questions"
                    : intent === "accept"
                      ? "Accept"
                      : "Decline"}
                </button>
              ))}
        </div>
        {aiEnabled && (
          <p className="text-xs text-text-muted">
            Drafts use only the request and your profile. Check and edit before
            sending.
          </p>
        )}
      </div>

      <label htmlFor={`${uid}-reply`} className="sr-only">
        Your reply
      </label>
      <textarea
        id={`${uid}-reply`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={4000}
        rows={5}
        placeholder="Write a reply to the hirer…"
        aria-busy={drafting !== null}
        className="w-full resize-y rounded-md border border-border bg-bg px-3 py-3 text-base text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none"
      />

      <div className="flex flex-wrap gap-3">
        {status === "new" && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => send("declined")}
              className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border px-5 font-semibold hover:border-text-muted disabled:opacity-60 sm:flex-none"
            >
              {hasText ? "Decline & send" : "Decline"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => send("accepted")}
              className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-accent px-5 font-bold text-on-accent hover:brightness-110 disabled:opacity-60 sm:flex-none"
            >
              {hasText ? "Accept & send" : "Accept"}
            </button>
          </>
        )}
        <button
          type="button"
          disabled={busy || !hasText}
          onClick={() => send()}
          className={
            status === "new"
              ? "flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border px-5 font-semibold hover:border-text-muted disabled:opacity-60 sm:flex-none"
              : "flex min-h-11 items-center justify-center self-start rounded-lg bg-accent px-5 font-bold text-on-accent hover:brightness-110 disabled:opacity-60"
          }
        >
          {pending
            ? "Sending…"
            : status === "new"
              ? "Send reply only"
              : "Send reply"}
        </button>
        {existingReply && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setText(existingReply);
              setEditing(false);
              setError(null);
            }}
            className="flex min-h-11 items-center px-2 text-sm font-semibold text-text-muted hover:text-text"
          >
            Cancel
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
