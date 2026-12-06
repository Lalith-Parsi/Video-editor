"use client";

import { useActionState } from "react";
import { sendMagicLink, signInWithGoogle, type LoginState } from "./actions";

const initial: LoginState = { status: "idle" };

export function LoginForm({
  next,
  google,
}: {
  next: string | null;
  google: boolean;
}) {
  const [state, action, pending] = useActionState(sendMagicLink, initial);

  if (state.status === "sent") {
    return (
      <div className="flex flex-col gap-3" role="status">
        <h2 className="font-display text-xl font-bold">Check your email</h2>
        <p className="text-text-muted">
          We sent a sign-in link to{" "}
          <span className="text-text">{state.email}</span>. Open it on this
          device to continue.
        </p>
        <p className="text-sm text-text-muted">
          Running locally? The email is in the local inbox at{" "}
          <a
            className="text-accent underline"
            href="http://127.0.0.1:54324"
            target="_blank"
            rel="noreferrer"
          >
            127.0.0.1:54324
          </a>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <form action={action} className="flex flex-col gap-3" noValidate>
        <input type="hidden" name="next" value={next ?? ""} />
        <label htmlFor="email" className="text-sm text-text-muted">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          aria-invalid={state.status === "error"}
          aria-describedby={
            state.status === "error" ? "email-error" : undefined
          }
          className="min-h-12 rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none"
        />
        {state.status === "error" && (
          <p id="email-error" className="text-sm text-danger">
            {state.message}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="mt-1 min-h-12 rounded-lg bg-accent font-bold text-on-accent transition-opacity disabled:opacity-60"
        >
          {pending ? "Sending…" : "Email me a sign-in link"}
        </button>
      </form>

      {google && (
        <>
          <div className="flex items-center gap-3 text-xs text-text-muted">
            <span className="h-px flex-1 bg-border" />
            or
            <span className="h-px flex-1 bg-border" />
          </div>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next ?? ""} />
            <button
              type="submit"
              className="min-h-12 w-full rounded-lg border border-border bg-surface font-semibold text-text hover:border-text-muted"
            >
              Continue with Google
            </button>
          </form>
        </>
      )}
    </div>
  );
}
