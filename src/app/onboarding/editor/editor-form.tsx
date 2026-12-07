"use client";

import { useActionState, useState } from "react";
import { DisciplinePicker } from "@/components/discipline-picker";
import { LocationFields } from "@/components/location-fields";
import { PriceHint } from "@/components/price-hint";
import { suggestionsFor } from "@/lib/disciplines";
import { AVAILABILITY } from "@/lib/validation/editor";
import { saveEditorProfile, type EditorFormState } from "./actions";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  state: EditorFormState;
  children: (props: {
    id: string;
    name: string;
    defaultValue: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
    className: string;
  }) => React.ReactNode;
};

function Field({ name, label, hint, state, children }: FieldProps) {
  const id = `f-${name}`;
  const error = state.errors[name as keyof EditorFormState["errors"]];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({
        id,
        name,
        defaultValue: state.values[name] ?? "",
        "aria-invalid": Boolean(error),
        "aria-describedby": describedBy || undefined,
        className: inputClass,
      })}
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

const MAX_SUGGESTIONS = 12;

function splitTags(value: string) {
  return value
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Comma-separated tag input with clickable suggestion chips that append to it. */
function TagField({
  name,
  label,
  hint,
  state,
  suggestions,
}: {
  name: "niches" | "styles" | "tools";
  label: string;
  hint: string;
  state: EditorFormState;
  suggestions: string[];
}) {
  const [value, setValue] = useState(state.values[name] ?? "");
  const present = new Set(splitTags(value).map((t) => t.toLowerCase()));
  const remaining = suggestions
    .filter((s) => !present.has(s.toLowerCase()))
    .slice(0, MAX_SUGGESTIONS);
  const id = `f-${name}`;

  return (
    <Field name={name} label={label} hint={hint} state={state}>
      {(p) => (
        <>
          <input
            {...p}
            defaultValue={undefined}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          {remaining.length > 0 && (
            <ul
              aria-label={`Suggested ${label.toLowerCase()}`}
              className="flex flex-wrap gap-2"
            >
              {remaining.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    aria-controls={id}
                    aria-label={`Add ${s} to ${label.toLowerCase()}`}
                    onClick={() =>
                      setValue((v) => [...splitTags(v), s].join(", "))
                    }
                    className="inline-flex min-h-11 items-center rounded-pill border border-dashed border-border px-4 text-sm text-text-muted transition-colors hover:border-text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span aria-hidden="true" className="mr-1">
                      +
                    </span>
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Field>
  );
}

export function EditorForm({
  initial,
  isEdit,
}: {
  initial: Record<string, string>;
  isEdit: boolean;
}) {
  const [state, action, pending] = useActionState(saveEditorProfile, {
    values: initial,
    errors: {},
  });

  return (
    // key resets uncontrolled inputs to the submitted values after a failed save
    <form
      key={JSON.stringify(state.values)}
      action={action}
      noValidate
      className="flex flex-col gap-8"
    >
      <EditorFields state={state} />

      {state.errors.form && (
        <p role="alert" className="text-sm text-danger">
          {state.errors.form}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-lg bg-accent px-8 font-bold text-on-accent disabled:opacity-60 sm:self-start"
      >
        {pending ? "Saving…" : isEdit ? "Save changes" : "Create my profile"}
      </button>
    </form>
  );
}

/** Remounted with the form (its `key`), so discipline state resets to the submitted values. */
function EditorFields({ state }: { state: EditorFormState }) {
  const [disciplines, setDisciplines] = useState<(string | null)[]>(() => [
    state.values.primaryDiscipline || null,
    ...splitTags(state.values.secondaryDisciplines ?? ""),
  ]);

  return (
    <>
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-lg font-bold">
          About you
        </legend>
        <Field name="name" label="Display name" state={state}>
          {(p) => <input {...p} autoComplete="name" maxLength={80} />}
        </Field>
        <Field
          name="handle"
          label="Handle"
          hint="Your profile link: /@handle. 3–30 lowercase letters, numbers or underscores."
          state={state}
        >
          {(p) => (
            <div className="flex items-center rounded-md border border-border bg-bg focus-within:border-accent">
              <span className="pl-4 text-text-muted" aria-hidden="true">
                @
              </span>
              <input
                {...p}
                className="min-h-12 w-full bg-transparent px-1 pr-4 text-text focus:outline-none"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={31}
              />
            </div>
          )}
        </Field>
        <Field
          name="headline"
          label="Headline"
          hint="One line, e.g. “Fast-cut gaming editor for YouTube” or “Stylized Blender product renders”."
          state={state}
        >
          {(p) => <input {...p} maxLength={120} />}
        </Field>
        <Field
          name="bio"
          label="Bio"
          hint="Optional. Who you work with and how you work."
          state={state}
        >
          {(p) => (
            <textarea
              {...p}
              rows={4}
              maxLength={2000}
              className={`${p.className} py-3`}
            />
          )}
        </Field>
        <LocationFields
          defaultCountry={state.values.country}
          defaultCity={state.values.city}
          defaultTimezone={state.values.timezone}
          errors={{
            country: state.errors.country,
            city: state.errors.city,
            timezone: state.errors.timezone,
          }}
          countryRequired
        />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-lg font-bold">
          Your work
        </legend>
        <DisciplinePicker
          defaultPrimary={state.values.primaryDiscipline}
          defaultSecondaries={splitTags(
            state.values.secondaryDisciplines ?? "",
          )}
          errors={{
            primaryDiscipline: state.errors.primaryDiscipline,
            secondaryDisciplines: state.errors.secondaryDisciplines,
          }}
          onChange={(primary, secondaries) =>
            setDisciplines([primary, ...secondaries])
          }
        />
        <TagField
          name="niches"
          label="Niches"
          hint="Comma-separated, or tap a suggestion."
          state={state}
          suggestions={suggestionsFor(disciplines, "niches")}
        />
        <TagField
          name="styles"
          label="Styles"
          hint="Optional. Comma-separated, or tap a suggestion."
          state={state}
          suggestions={suggestionsFor(disciplines, "styles")}
        />
        <TagField
          name="tools"
          label="Tools"
          hint="Optional. Comma-separated, or tap a suggestion."
          state={state}
          suggestions={suggestionsFor(disciplines, "tools")}
        />
        <Field
          name="languages"
          label="Languages"
          hint="Comma-separated, e.g. English, Hindi."
          state={state}
        >
          {(p) => <input {...p} />}
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-3">
        <legend className="mb-4 font-display text-lg font-bold">
          Rates and availability
        </legend>
        <Field name="rate" label="Starting rate (USD)" state={state}>
          {(p) => (
            <input {...p} type="number" inputMode="decimal" min={1} step="1" />
          )}
        </Field>
        <div className="sm:col-span-3 sm:row-start-2">
          <PriceHint
            audience="creator"
            kind="creator"
            discipline={disciplines[0] ?? null}
            country={state.values.country || null}
          />
        </div>
        <Field name="turnaroundDays" label="Turnaround (days)" state={state}>
          {(p) => (
            <input
              {...p}
              type="number"
              inputMode="numeric"
              min={1}
              max={90}
              step="1"
            />
          )}
        </Field>
        <Field name="availability" label="Availability" state={state}>
          {(p) => (
            <select {...p}>
              <option value="" disabled>
                Choose…
              </option>
              {AVAILABILITY.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </fieldset>
    </>
  );
}
