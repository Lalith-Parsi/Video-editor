"use client";

import { useActionState, useId, useMemo, useState } from "react";
import { DisciplinePicker } from "@/components/discipline-picker";
import { LocationFields } from "@/components/location-fields";
import { PriceHint } from "@/components/price-hint";
import { AGENCY_SERVICES, TEAM_SIZES } from "@/lib/agencies";
import { countryName, countryOptions } from "@/lib/geo";
import { AVAILABILITY } from "@/lib/validation/editor";
import { saveAgencyProfile, type AgencyFormState } from "./actions";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

type ErrorKey = keyof AgencyFormState["errors"];

type FieldProps = {
  name: string;
  label: string;
  hint?: string;
  state: AgencyFormState;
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
  const error = state.errors[name as ErrorKey];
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

const splitList = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

function teamSizeLabel(size: string) {
  return size === "51+" ? "51+ people" : `${size.replace("-", "–")} people`;
}

/** Multi-select service chips (checkboxes). Submits one `services` value per checked chip. */
function ServicesPicker({ state }: { state: AgencyFormState }) {
  const selected = new Set(splitList(state.values.services));
  const error = state.errors.services;
  const id = "f-services";
  return (
    <fieldset
      className="flex flex-col gap-3"
      aria-invalid={Boolean(error)}
      aria-describedby={[`${id}-hint`, error && `${id}-error`]
        .filter(Boolean)
        .join(" ")}
    >
      <legend className="text-sm font-semibold">Services</legend>
      <p id={`${id}-hint`} className="-mt-1 text-xs text-text-muted">
        Pick everything your team delivers. At least one.
      </p>
      <ul className="flex flex-wrap gap-2">
        {AGENCY_SERVICES.map((s) => (
          <li key={s.slug}>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill border border-border px-4 text-sm transition-colors hover:border-text-muted has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
              <input
                type="checkbox"
                name="services"
                value={s.slug}
                defaultChecked={selected.has(s.slug)}
                className="sr-only"
              />
              {s.label}
            </label>
          </li>
        ))}
      </ul>
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** Compact "Also works from" picker: a country select that adds removable chips. */
function OtherCountriesPicker({ state }: { state: AgencyFormState }) {
  const id = useId();
  const [codes, setCodes] = useState<string[]>(() =>
    splitList(state.values.otherCountries),
  );
  const options = useMemo(() => countryOptions(), []);
  const error = state.errors.otherCountries;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={`${id}-add`} className="text-sm font-semibold">
        Also works from
      </label>
      <select
        id={`${id}-add`}
        value=""
        onChange={(e) => {
          const code = e.target.value;
          if (code && !codes.includes(code)) setCodes([...codes, code]);
        }}
        aria-invalid={Boolean(error)}
        aria-describedby={[hintId, error && errorId].filter(Boolean).join(" ")}
        className={inputClass}
      >
        <option value="">Add a country…</option>
        {options
          .filter((o) => !codes.includes(o.code))
          .map((o) => (
            <option key={o.code} value={o.code}>
              {o.name}
            </option>
          ))}
      </select>
      <p id={hintId} className="text-xs text-text-muted">
        Optional. Other countries where your team has people.
      </p>
      {codes.length > 0 && (
        <ul aria-label="Also works from" className="flex flex-wrap gap-2">
          {codes.map((code) => (
            <li key={code}>
              <input type="hidden" name="otherCountries" value={code} />
              <button
                type="button"
                onClick={() => setCodes(codes.filter((c) => c !== code))}
                aria-label={`Remove ${countryName(code) ?? code}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-pill border border-border px-4 text-sm hover:border-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {countryName(code) ?? code}
                <svg
                  aria-hidden="true"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function AgencyForm({
  initial,
  isEdit,
}: {
  initial: Record<string, string>;
  isEdit: boolean;
}) {
  const [state, action, pending] = useActionState(saveAgencyProfile, {
    values: initial,
    errors: {},
  });
  const [primaryDiscipline, setPrimaryDiscipline] = useState<string | null>(
    initial.primaryDiscipline || null,
  );

  return (
    // key resets uncontrolled inputs to the submitted values after a failed save
    <form
      key={JSON.stringify(state.values)}
      action={action}
      noValidate
      className="flex flex-col gap-8"
    >
      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-lg font-bold">
          About the agency
        </legend>
        <Field name="name" label="Agency name" state={state}>
          {(p) => <input {...p} autoComplete="organization" maxLength={80} />}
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
          hint="One line, e.g. “Full-funnel video studio for DTC brands”."
          state={state}
        >
          {(p) => <input {...p} maxLength={120} />}
        </Field>
        <Field
          name="bio"
          label="Description"
          hint="Optional. Who you work with, how a project runs, notable clients."
          state={state}
        >
          {(p) => (
            <textarea
              {...p}
              rows={5}
              maxLength={2000}
              className={`${p.className} py-3`}
            />
          )}
        </Field>
        <Field name="website" label="Website" hint="Optional." state={state}>
          {(p) => (
            <input
              {...p}
              type="url"
              inputMode="url"
              autoComplete="url"
              placeholder="https://"
              maxLength={200}
            />
          )}
        </Field>
        <Field name="teamSize" label="Team size" state={state}>
          {(p) => (
            <select {...p}>
              <option value="" disabled>
                Choose…
              </option>
              {TEAM_SIZES.map((s) => (
                <option key={s} value={s}>
                  {teamSizeLabel(s)}
                </option>
              ))}
            </select>
          )}
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-lg font-bold">
          Headquarters
        </legend>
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
        <OtherCountriesPicker state={state} />
      </fieldset>

      <fieldset className="flex flex-col gap-5">
        <legend className="mb-4 font-display text-lg font-bold">
          What you do
        </legend>
        <ServicesPicker state={state} />
        <DisciplinePicker
          defaultPrimary={state.values.primaryDiscipline}
          defaultSecondaries={splitList(state.values.secondaryDisciplines)}
          errors={{
            primaryDiscipline: state.errors.primaryDiscipline,
            secondaryDisciplines: state.errors.secondaryDisciplines,
          }}
          onChange={(primary) => setPrimaryDiscipline(primary)}
        />
        <Field
          name="niches"
          label="Niches"
          hint="Optional. Comma-separated, e.g. Beauty, SaaS, Gaming."
          state={state}
        >
          {(p) => <input {...p} />}
        </Field>
        <Field
          name="languages"
          label="Languages"
          hint="Comma-separated, e.g. English, Spanish."
          state={state}
        >
          {(p) => <input {...p} />}
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 font-display text-lg font-bold">
          Budget and availability
        </legend>
        <Field
          name="budgetMin"
          label="Typical project from (USD)"
          hint="Optional."
          state={state}
        >
          {(p) => (
            <input {...p} type="number" inputMode="numeric" min={0} step="1" />
          )}
        </Field>
        <Field
          name="budgetMax"
          label="Typical project up to (USD)"
          hint="Optional."
          state={state}
        >
          {(p) => (
            <input {...p} type="number" inputMode="numeric" min={0} step="1" />
          )}
        </Field>
        <div className="sm:col-span-2">
          <PriceHint
            audience="agency"
            kind="agency"
            discipline={primaryDiscipline}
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
        {pending
          ? "Saving…"
          : isEdit
            ? "Save changes"
            : "Create agency profile"}
      </button>
    </form>
  );
}
