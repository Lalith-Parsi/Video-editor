"use client";

import { useId, useState } from "react";
import {
  DISCIPLINES,
  isDiscipline,
  type DisciplineSlug,
} from "@/lib/disciplines";

export const MAX_SECONDARY_DISCIPLINES = 4;

/**
 * Primary discipline (radio cards) + up to 4 secondary disciplines (checkbox chips).
 * Submits `primaryDiscipline` and one `secondaryDisciplines` value per checked chip.
 */
export function DisciplinePicker({
  defaultPrimary,
  defaultSecondaries = [],
  errors = {},
  onChange,
}: {
  defaultPrimary?: string | null;
  defaultSecondaries?: string[];
  errors?: { primaryDiscipline?: string; secondaryDisciplines?: string };
  onChange?: (
    primary: DisciplineSlug | null,
    secondaries: DisciplineSlug[],
  ) => void;
}) {
  const id = useId();
  const [primary, setPrimary] = useState<DisciplineSlug | null>(
    isDiscipline(defaultPrimary) ? defaultPrimary : null,
  );
  const [secondaries, setSecondaries] = useState<DisciplineSlug[]>(() =>
    defaultSecondaries
      .filter(isDiscipline)
      .filter((s) => s !== defaultPrimary)
      .slice(0, MAX_SECONDARY_DISCIPLINES),
  );

  function update(
    nextPrimary: DisciplineSlug | null,
    nextSecondaries: DisciplineSlug[],
  ) {
    const cleaned = nextSecondaries.filter((s) => s !== nextPrimary);
    setPrimary(nextPrimary);
    setSecondaries(cleaned);
    onChange?.(nextPrimary, cleaned);
  }

  const atLimit = secondaries.length >= MAX_SECONDARY_DISCIPLINES;
  const primaryErrorId = `${id}-primary-error`;
  const secondaryHintId = `${id}-secondary-hint`;
  const secondaryErrorId = `${id}-secondary-error`;

  return (
    <div className="flex flex-col gap-6">
      <fieldset
        className="flex flex-col gap-3"
        aria-invalid={Boolean(errors.primaryDiscipline)}
        aria-describedby={errors.primaryDiscipline ? primaryErrorId : undefined}
      >
        <legend className="mb-2 text-sm font-semibold">
          What do you mainly do?
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {DISCIPLINES.map((d) => (
            <label
              key={d.slug}
              className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-border bg-bg px-4 py-3 transition-colors hover:border-text-muted has-checked:border-accent has-checked:bg-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
            >
              <input
                type="radio"
                name="primaryDiscipline"
                value={d.slug}
                checked={primary === d.slug}
                onChange={() => update(d.slug, secondaries)}
                className="h-5 w-5 shrink-0 accent-accent"
              />
              <span className="font-semibold">{d.label}</span>
            </label>
          ))}
        </div>
        {errors.primaryDiscipline && (
          <p id={primaryErrorId} className="text-sm text-danger">
            {errors.primaryDiscipline}
          </p>
        )}
      </fieldset>

      <fieldset
        className="flex flex-col gap-3"
        aria-invalid={Boolean(errors.secondaryDisciplines)}
        aria-describedby={[
          secondaryHintId,
          errors.secondaryDisciplines && secondaryErrorId,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <legend className="mb-2 text-sm font-semibold">
          Anything else you do?
        </legend>
        <p id={secondaryHintId} className="-mt-2 text-xs text-text-muted">
          Optional. Pick up to {MAX_SECONDARY_DISCIPLINES}.
          {atLimit ? " You've picked the maximum." : ""}
        </p>
        <div className="flex flex-wrap gap-2">
          {DISCIPLINES.filter((d) => d.slug !== primary).map((d) => {
            const checked = secondaries.includes(d.slug);
            const disabled = !checked && atLimit;
            return (
              <label
                key={d.slug}
                className={`inline-flex min-h-11 items-center gap-2 rounded-pill border px-4 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
                  checked
                    ? "border-accent bg-accent text-on-accent"
                    : "border-border text-text"
                } ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:border-text-muted"}`}
              >
                <input
                  type="checkbox"
                  name="secondaryDisciplines"
                  value={d.slug}
                  checked={checked}
                  disabled={disabled}
                  onChange={(e) =>
                    update(
                      primary,
                      e.target.checked
                        ? [...secondaries, d.slug]
                        : secondaries.filter((s) => s !== d.slug),
                    )
                  }
                  className="sr-only"
                />
                {d.label}
              </label>
            );
          })}
        </div>
        {errors.secondaryDisciplines && (
          <p id={secondaryErrorId} className="text-sm text-danger">
            {errors.secondaryDisciplines}
          </p>
        )}
      </fieldset>
    </div>
  );
}
