"use client";

import { useActionState } from "react";
import { LocationFields } from "@/components/location-fields";
import { saveHirerProfile, type HirerFormState } from "./actions";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

function TextField({
  name,
  label,
  hint,
  autoComplete,
  state,
}: {
  name: "name" | "company";
  label: string;
  hint?: string;
  autoComplete: string;
  state: HirerFormState;
}) {
  const id = `f-${name}`;
  const error = state.errors[name];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        name={name}
        defaultValue={state.values[name] ?? ""}
        autoComplete={autoComplete}
        maxLength={80}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy || undefined}
        className={inputClass}
      />
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function HirerForm({ initial }: { initial: Record<string, string> }) {
  const [state, action, pending] = useActionState(saveHirerProfile, {
    values: initial,
    errors: {},
  });

  return (
    // key resets uncontrolled inputs to the submitted values after a failed save
    <form
      key={JSON.stringify(state.values)}
      action={action}
      noValidate
      className="flex flex-col gap-5"
    >
      <TextField
        name="name"
        label="Your name"
        autoComplete="name"
        state={state}
      />
      <TextField
        name="company"
        label="Company or channel"
        hint="Optional."
        autoComplete="organization"
        state={state}
      />
      <LocationFields
        defaultCountry={state.values.country}
        defaultCity={state.values.city}
        defaultTimezone={state.values.timezone}
        errors={{
          country: state.errors.country,
          city: state.errors.city,
          timezone: state.errors.timezone,
        }}
      />

      {state.errors.form && (
        <p role="alert" className="text-sm text-danger">
          {state.errors.form}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-3 min-h-12 rounded-lg bg-accent px-8 font-bold text-on-accent disabled:opacity-60 sm:self-start"
      >
        {pending ? "Saving…" : "Start browsing creators"}
      </button>
    </form>
  );
}
