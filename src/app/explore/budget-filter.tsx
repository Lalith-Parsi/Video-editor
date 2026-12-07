"use client";

import Form from "next/form";
import { useRouter } from "next/navigation";
import { useId } from "react";

/**
 * Max-budget picker for agencies on /explore. Navigates as soon as a value is picked;
 * without JavaScript it's a plain GET form with an Apply button.
 */
export function BudgetFilter({
  value,
  options,
  hrefs,
  hidden,
}: {
  value: number | null;
  /** Budget caps in whole USD. */
  options: readonly number[];
  /** Explore URL for each choice; "" is Any budget. */
  hrefs: Record<string, string>;
  /** The other active params, kept when the form is submitted without JS. */
  hidden: Record<string, string>;
}) {
  const router = useRouter();
  const id = useId();

  return (
    <Form action="/explore" scroll={false} className="flex shrink-0">
      {Object.entries(hidden).map(([name, v]) => (
        <input key={name} type="hidden" name={name} value={v} />
      ))}
      <label htmlFor={id} className="sr-only">
        Budget
      </label>
      <select
        id={id}
        name="budget"
        value={value ? String(value) : ""}
        onChange={(e) => {
          const href = hrefs[e.target.value];
          if (href) router.push(href, { scroll: false });
        }}
        className={`min-h-11 max-w-44 cursor-pointer truncate rounded-pill border bg-bg px-4 text-sm font-semibold focus:border-accent focus:outline-none ${
          value ? "border-accent text-text" : "border-border text-text"
        }`}
      >
        <option value="">Any budget</option>
        {options.map((o) => (
          <option key={o} value={String(o)}>
            Up to ${o.toLocaleString("en-US")}
          </option>
        ))}
      </select>
      <noscript>
        <button
          type="submit"
          className="ml-2 min-h-11 rounded-pill border border-border px-4 text-sm font-semibold"
        >
          Apply
        </button>
      </noscript>
    </Form>
  );
}
