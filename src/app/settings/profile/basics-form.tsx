"use client";

import { useActionState } from "react";
import { updateProfileBasics, type ProfileBasicsState } from "./actions";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

export function BasicsForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState<ProfileBasicsState, FormData>(
    updateProfileBasics,
    { values: initial, errors: {} },
  );

  const nameError = state.errors.name;
  const countryError = state.errors.country;

  return (
    // key resets uncontrolled inputs to the submitted values after a save
    <form
      key={JSON.stringify(state.values)}
      action={action}
      noValidate
      className="flex flex-col gap-5"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="f-name" className="text-sm font-semibold">
          Display name
        </label>
        <input
          id="f-name"
          name="name"
          defaultValue={state.values.name ?? ""}
          autoComplete="name"
          maxLength={80}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? "f-name-error" : undefined}
          className={inputClass}
        />
        {nameError && (
          <p id="f-name-error" className="text-sm text-danger">
            {nameError}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="f-country" className="text-sm font-semibold">
          Country
        </label>
        <input
          id="f-country"
          name="country"
          defaultValue={state.values.country ?? ""}
          autoComplete="country-name"
          maxLength={56}
          aria-invalid={Boolean(countryError)}
          aria-describedby={countryError ? "f-country-error" : "f-country-hint"}
          className={inputClass}
        />
        <p id="f-country-hint" className="text-xs text-text-muted">
          Optional.
        </p>
        {countryError && (
          <p id="f-country-error" className="text-sm text-danger">
            {countryError}
          </p>
        )}
      </div>
      {state.errors.form && (
        <p role="alert" className="text-sm text-danger">
          {state.errors.form}
        </p>
      )}
      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-12 items-center justify-center rounded-pill bg-accent px-6 font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {pending ? "Saving…" : "Save changes"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-success">
          {state.saved && !pending ? "Saved." : ""}
        </p>
      </div>
    </form>
  );
}
