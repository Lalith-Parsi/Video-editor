"use client";

import { useState, useTransition } from "react";
import { sendFeedback } from "@/app/feedback/actions";

const KINDS = [
  { value: "bug", label: "Something broke" },
  { value: "idea", label: "Idea" },
  { value: "love", label: "I liked this" },
  { value: "other", label: "Other" },
] as const;

/** Floating "Feedback" button on every page; opens a small form that saves to the feedback table. */
export function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("idea");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    { type: "idle" } | { type: "sent" } | { type: "error"; text: string }
  >({ type: "idle" });
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await sendFeedback({ kind, message, email, page: window.location.pathname });
      if (res.ok) {
        setStatus({ type: "sent" });
        setMessage("");
      } else {
        setStatus({ type: "error", text: res.error });
      }
    });
  }

  return (
    <div className="fixed right-4 bottom-4 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Send feedback"
          className="w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-4 shadow-2xl"
        >
          {status.type === "sent" ? (
            <div className="flex flex-col gap-3">
              <p className="font-semibold">Thanks! We read every note.</p>
              <button
                type="button"
                onClick={() => setStatus({ type: "idle" })}
                className="min-h-10 self-start rounded-pill border border-border px-4 text-sm font-semibold hover:border-text-muted"
              >
                Send another
              </button>
            </div>
          ) : (
            <form onSubmit={submit} className="flex flex-col gap-3">
              <p className="font-display text-lg font-bold">
                How is Ritmo.ai working for you?
              </p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type">
                {KINDS.map((k) => (
                  <button
                    key={k.value}
                    type="button"
                    role="radio"
                    aria-checked={kind === k.value}
                    onClick={() => setKind(k.value)}
                    className={`min-h-9 rounded-pill border px-3 text-sm ${
                      kind === k.value
                        ? "border-accent bg-accent text-on-accent font-semibold"
                        : "border-border hover:border-text-muted"
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-text-muted">What happened, or what would you change?</span>
                <textarea
                  required
                  minLength={3}
                  maxLength={4000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="rounded-md border border-border bg-bg p-2 text-text"
                />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-text-muted">Email (optional, if you&apos;d like a reply)</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-10 rounded-md border border-border bg-bg px-2 text-text"
                />
              </label>
              {status.type === "error" && (
                <p role="alert" className="text-sm text-danger">
                  {status.text}
                </p>
              )}
              <button
                type="submit"
                disabled={pending}
                className="min-h-11 rounded-pill bg-accent px-4 font-semibold text-on-accent disabled:opacity-60"
              >
                {pending ? "Sending…" : "Send feedback"}
              </button>
            </form>
          )}
        </div>
      )}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="min-h-11 rounded-pill bg-accent px-5 font-semibold text-on-accent shadow-lg"
      >
        {open ? "Close" : "Feedback"}
      </button>
    </div>
  );
}
