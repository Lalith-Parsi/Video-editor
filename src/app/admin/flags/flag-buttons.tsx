"use client";

import { useState, useTransition } from "react";
import { reviewFlag } from "./actions";

type Decision = "dismiss" | "action" | "release" | "keep_held";

const BUTTONS: Record<
  Decision,
  { label: string; busy: string; primary?: boolean }
> = {
  release: { label: "Release to recipient", busy: "Releasing…", primary: true },
  keep_held: { label: "Keep held", busy: "Saving…" },
  action: { label: "Mark actioned", busy: "Saving…" },
  dismiss: { label: "Dismiss", busy: "Dismissing…" },
};

export function FlagButtons({
  flagId,
  held,
}: {
  flagId: number;
  /** the subject is a hire request currently hidden from its recipient */
  held: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useState<Decision | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decisions: Decision[] = held
    ? ["release", "keep_held", "dismiss"]
    : ["action", "dismiss"];

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-2">
        {decisions.map((d) => {
          const b = BUTTONS[d];
          return (
            <button
              key={d}
              type="button"
              disabled={pending}
              onClick={() => {
                if (
                  d === "release" &&
                  !window.confirm("Show this request to its recipient?")
                )
                  return;
                setActive(d);
                startTransition(async () => {
                  setError(null);
                  const result = await reviewFlag(flagId, d);
                  if (!result.ok) setError(result.error);
                });
              }}
              className={
                b.primary
                  ? "flex min-h-11 items-center rounded-pill bg-accent px-4 text-sm font-bold text-on-accent disabled:opacity-60"
                  : "flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:border-text-muted disabled:opacity-60"
              }
            >
              {pending && active === d ? b.busy : b.label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
