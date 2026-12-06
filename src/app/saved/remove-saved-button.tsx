"use client";

import { useState, useTransition } from "react";
import { unsaveEditor } from "./actions";

export function RemoveSavedButton({
  editorId,
  name,
}: {
  editorId: string;
  name: string;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <span className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        aria-label={`Remove ${name} from saved`}
        onClick={() =>
          startTransition(async () => {
            setError(null);
            const result = await unsaveEditor(editorId);
            if (!result.ok) setError(result.error);
          })
        }
        className="flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold text-text-muted hover:border-text-muted hover:text-text disabled:opacity-60"
      >
        {pending ? "Removing…" : "Remove"}
      </button>
      {error && (
        <span role="alert" className="text-xs text-danger">
          {error}
        </span>
      )}
    </span>
  );
}
