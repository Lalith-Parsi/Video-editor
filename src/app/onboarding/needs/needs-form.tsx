"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { DISCIPLINES } from "@/lib/disciplines";
import { saveNeeds, type NeedsFormState } from "./actions";

const EXAMPLES = [
  "Blender product animations for a sneaker brand",
  "An agency to make our product launch video end to end: script, shoot, edit and cut-downs",
  "A YouTube editor for weekly 15-minute videos with captions and fast pacing",
];

const KINDS = [
  { value: "creator", label: "Individual creator" },
  { value: "agency", label: "Agency" },
  { value: "any", label: "Either" },
] as const;

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

const chipClass =
  "flex min-h-11 cursor-pointer items-center rounded-pill border border-border px-4 text-sm font-semibold transition-colors hover:border-text-muted has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-on-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent";

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm text-danger">
      {error}
    </p>
  );
}

export function NeedsForm({ initial }: { initial: NeedsFormState["values"] }) {
  const [state, action, pending] = useActionState(saveNeeds, {
    values: initial,
    errors: {},
  });
  const [description, setDescription] = useState(state.values.description);
  const { errors, values } = state;

  return (
    <form
      key={JSON.stringify(values)}
      action={action}
      noValidate
      className="flex flex-col gap-8"
    >
      <div className="flex flex-col gap-2">
        <label htmlFor="f-description" className="text-sm font-semibold">
          What are you hiring for?
        </label>
        <textarea
          id="f-description"
          name="description"
          rows={5}
          required
          minLength={10}
          maxLength={2000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          aria-invalid={Boolean(errors.description)}
          aria-describedby={`f-description-hint${errors.description ? " f-description-error" : ""}`}
          placeholder="The project, the look you want, where it will run…"
          className={`${inputClass} py-3 leading-relaxed`}
        />
        <div
          id="f-description-hint"
          className="flex flex-wrap items-center gap-2 text-xs text-text-muted"
        >
          <span>Try an example:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setDescription(ex)}
              className="min-h-11 rounded-pill border border-border px-3 text-left text-xs text-text transition-colors hover:border-accent"
            >
              {ex.length > 48 ? `${ex.slice(0, 46)}…` : ex}
            </button>
          ))}
        </div>
        <FieldError id="f-description-error" error={errors.description} />
      </div>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-sm font-semibold">
          Who would you like to hire?
        </legend>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <label key={k.value} className={chipClass}>
              <input
                type="radio"
                name="talentKind"
                value={k.value}
                defaultChecked={values.talentKind === k.value}
                className="sr-only"
              />
              {k.label}
            </label>
          ))}
        </div>
        <FieldError id="f-kind-error" error={errors.talentKind} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">
          Disciplines{" "}
          <span className="font-normal text-text-muted">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {DISCIPLINES.map((d) => (
            <label key={d.slug} className={chipClass}>
              <input
                type="checkbox"
                name="disciplines"
                value={d.slug}
                defaultChecked={values.disciplines.includes(d.slug)}
                className="sr-only"
              />
              {d.label}
            </label>
          ))}
        </div>
        <FieldError id="f-disciplines-error" error={errors.disciplines} />
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">
          Budget in USD{" "}
          <span className="font-normal text-text-muted">(optional)</span>
        </legend>
        <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
          <div className="flex flex-col gap-2">
            <label htmlFor="f-budget-min" className="text-xs text-text-muted">
              From
            </label>
            <input
              id="f-budget-min"
              name="budgetMin"
              inputMode="numeric"
              placeholder="500"
              defaultValue={values.budgetMin}
              aria-invalid={Boolean(errors.budgetMin)}
              aria-describedby={
                errors.budgetMin ? "f-budget-min-error" : undefined
              }
              className={inputClass}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor="f-budget-max" className="text-xs text-text-muted">
              Up to
            </label>
            <input
              id="f-budget-max"
              name="budgetMax"
              inputMode="numeric"
              placeholder="5000"
              defaultValue={values.budgetMax}
              aria-invalid={Boolean(errors.budgetMax)}
              aria-describedby={
                errors.budgetMax ? "f-budget-max-error" : undefined
              }
              className={inputClass}
            />
          </div>
        </div>
        <FieldError id="f-budget-min-error" error={errors.budgetMin} />
        <FieldError id="f-budget-max-error" error={errors.budgetMax} />
      </fieldset>

      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          name="shareWithCreators"
          defaultChecked={values.shareWithCreators}
          className="mt-1 size-5 shrink-0 accent-accent"
        />
        <span className="flex flex-col">
          <span className="font-semibold">Let matching creators see this</span>
          <span className="text-sm text-text-muted">
            Creators and agencies whose work fits can see your description and
            budget, so the right ones can reach out.
          </span>
        </span>
      </label>

      {errors.form && (
        <p role="alert" className="text-sm text-danger">
          {errors.form}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-lg bg-accent px-8 font-bold text-on-accent disabled:opacity-60"
        >
          {pending ? "Finding matches…" : "Show my matches"}
        </button>
        <Link
          href="/explore"
          className="flex min-h-11 items-center justify-center px-4 text-sm font-semibold text-text-muted hover:text-text"
        >
          Skip for now
        </Link>
      </div>
    </form>
  );
}
