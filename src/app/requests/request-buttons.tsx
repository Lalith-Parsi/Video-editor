"use client";

import { useState, useTransition } from "react";
import {
  answerHireRequest,
  withdrawHireRequest,
  type RequestActionResult,
} from "./actions";

function useRequestAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<RequestActionResult>) =>
    startTransition(async () => {
      setError(null);
      const result = await fn();
      if (!result.ok) setError(result.error);
    });
  return { pending, error, run };
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-danger">
      {error}
    </p>
  );
}

export function WithdrawButton({ requestId }: { requestId: string }) {
  const { pending, error, run } = useRequestAction();
  return (
    <div className="flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (
            window.confirm(
              "Withdraw this request? The editor won't be able to accept it.",
            )
          ) {
            run(() => withdrawHireRequest(requestId));
          }
        }}
        className="flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-semibold hover:border-text-muted disabled:opacity-60"
      >
        {pending ? "Withdrawing…" : "Withdraw"}
      </button>
      <ErrorText error={error} />
    </div>
  );
}

export function AnswerButtons({ requestId }: { requestId: string }) {
  const { pending, error, run } = useRequestAction();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => answerHireRequest(requestId, "declined"))}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg border border-border px-5 font-semibold hover:border-text-muted disabled:opacity-60 sm:flex-none"
        >
          Decline
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => answerHireRequest(requestId, "accepted"))}
          className="flex min-h-11 flex-1 items-center justify-center rounded-lg bg-accent px-5 font-bold text-on-accent hover:brightness-110 disabled:opacity-60 sm:flex-none"
        >
          Accept
        </button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}
