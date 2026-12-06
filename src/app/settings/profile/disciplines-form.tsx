"use client";

import { useActionState } from "react";
import { DisciplinePicker } from "@/components/discipline-picker";
import { updateDisciplines, type DisciplinesState } from "./actions";

export function DisciplinesForm({
  initial,
}: {
  initial: DisciplinesState["values"];
}) {
  const [state, action, pending] = useActionState(updateDisciplines, {
    values: initial,
    errors: {},
  });

  return (
    // key resets the picker to the saved values after a save
    <form
      key={JSON.stringify(state.values)}
      action={action}
      noValidate
      className="flex flex-col gap-5"
    >
      <DisciplinePicker
        defaultPrimary={state.values.primaryDiscipline}
        defaultSecondaries={state.values.secondaryDisciplines
          .split(",")
          .filter(Boolean)}
        errors={{
          primaryDiscipline: state.errors.primaryDiscipline,
          secondaryDisciplines: state.errors.secondaryDisciplines,
        }}
      />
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
          {pending ? "Saving…" : "Save disciplines"}
        </button>
        <p role="status" aria-live="polite" className="text-sm text-success">
          {state.saved && !pending ? "Saved." : ""}
        </p>
      </div>
    </form>
  );
}
