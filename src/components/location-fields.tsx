"use client";

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  countryFlag,
  countryName,
  countryOptions,
  gmtOffsetLabel,
} from "@/lib/geo";

const inputClass =
  "min-h-12 w-full rounded-md border border-border bg-bg px-4 text-text placeholder:text-text-muted/70 focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

type LocationErrors = { country?: string; city?: string; timezone?: string };

type Zone = { value: string; label: string };

// Time zone list + browser zone only exist on the client (and depend on the current date for
// offsets), so they're read with useSyncExternalStore: null during SSR/hydration, real after.
let zoneCache: { zones: Zone[]; browserZone: string } | null = null;
function readZones() {
  if (!zoneCache) {
    const now = new Date();
    const names =
      typeof Intl.supportedValuesOf === "function"
        ? Intl.supportedValuesOf("timeZone")
        : [];
    const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
    const all = new Set(names);
    if (browserZone) all.add(browserZone);
    all.add("UTC");
    zoneCache = {
      browserZone,
      zones: [...all].sort().map((value) => {
        const offset = gmtOffsetLabel(value, now);
        const name = value.replaceAll("_", " ");
        return { value, label: offset ? `${name} (${offset})` : name };
      }),
    };
  }
  return zoneCache;
}
const noopSubscribe = () => () => {};
const serverZones = () => null;

function fieldDescribedBy(...ids: (string | false | undefined)[]) {
  return ids.filter(Boolean).join(" ") || undefined;
}

export function LocationFields({
  defaultCountry,
  defaultCity,
  defaultTimezone,
  errors = {},
  countryRequired = false,
}: {
  defaultCountry?: string | null;
  defaultCity?: string | null;
  defaultTimezone?: string | null;
  errors?: LocationErrors;
  /** Shows "Required" instead of "Optional" in the country hint (validation is server-side). */
  countryRequired?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <CountryCombobox
          id={`${id}-country`}
          defaultCountry={defaultCountry ?? ""}
          error={errors.country}
          required={countryRequired}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={`${id}-city`} className="text-sm font-semibold">
            City
          </label>
          <input
            id={`${id}-city`}
            name="city"
            defaultValue={defaultCity ?? ""}
            autoComplete="address-level2"
            maxLength={80}
            aria-invalid={Boolean(errors.city)}
            aria-describedby={fieldDescribedBy(
              `${id}-city-hint`,
              errors.city && `${id}-city-error`,
            )}
            className={inputClass}
          />
          <p id={`${id}-city-hint`} className="text-xs text-text-muted">
            Optional.
          </p>
          {errors.city && (
            <p id={`${id}-city-error`} className="text-sm text-danger">
              {errors.city}
            </p>
          )}
        </div>
      </div>
      <TimezoneSelect
        id={`${id}-timezone`}
        defaultTimezone={defaultTimezone ?? ""}
        error={errors.timezone}
      />
    </div>
  );
}

function TimezoneSelect({
  id,
  defaultTimezone,
  error,
}: {
  id: string;
  defaultTimezone: string;
  error?: string;
}) {
  const data = useSyncExternalStore(noopSubscribe, readZones, serverZones);
  // null = untouched: fall back to the saved zone, then the browser's.
  const [chosen, setChosen] = useState<string | null>(null);
  const value = chosen ?? (defaultTimezone || data?.browserZone || "");

  const zones = useMemo(() => {
    if (!data)
      return defaultTimezone
        ? [
            {
              value: defaultTimezone,
              label: defaultTimezone.replaceAll("_", " "),
            },
          ]
        : [];
    if (defaultTimezone && !data.zones.some((z) => z.value === defaultTimezone))
      return [
        { value: defaultTimezone, label: defaultTimezone },
        ...data.zones,
      ];
    return data.zones;
  }, [data, defaultTimezone]);

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        Time zone
      </label>
      <select
        id={id}
        name="timezone"
        value={value}
        onChange={(e) => setChosen(e.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={fieldDescribedBy(
          `${id}-hint`,
          error && `${id}-error`,
        )}
        className={inputClass}
      >
        <option value="">Not set</option>
        {zones.map((z) => (
          <option key={z.value} value={z.value}>
            {z.label}
          </option>
        ))}
      </select>
      <p id={`${id}-hint`} className="text-xs text-text-muted">
        Helps people plan around your hours.
      </p>
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const MAX_RESULTS = 50;

function CountryCombobox({
  id,
  defaultCountry,
  error,
  required,
}: {
  id: string;
  defaultCountry: string;
  error?: string;
  required: boolean;
}) {
  const options = useMemo(() => countryOptions(), []);
  const [code, setCode] = useState(defaultCountry);
  const [query, setQuery] = useState(() => countryName(defaultCountry) ?? "");
  const [typed, setTyped] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const listId = `${id}-list`;
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!typed || !q) return options;
    const starts = options.filter((o) => o.name.toLowerCase().startsWith(q));
    const contains = options.filter(
      (o) =>
        !o.name.toLowerCase().startsWith(q) &&
        (o.name.toLowerCase().includes(q) || o.code.toLowerCase() === q),
    );
    return [...starts, ...contains];
  }, [options, query, typed]);
  const shown = matches.slice(0, typed ? MAX_RESULTS : matches.length);
  const activeOption = open ? shown[active] : undefined;

  useEffect(() => {
    if (activeOption)
      document
        .getElementById(`${listId}-${activeOption.code}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [activeOption, listId]);

  function select(next: { code: string; name: string } | null) {
    setCode(next?.code ?? "");
    setQuery(next?.name ?? "");
    setTyped(false);
    setOpen(false);
  }

  function openList() {
    const idx = shown.findIndex((o) => o.code === code);
    setActive(idx >= 0 ? idx : 0);
    setOpen(true);
  }

  function commitTyped() {
    const q = query.trim().toLowerCase();
    if (!q) return select(null);
    const exact = options.find(
      (o) => o.name.toLowerCase() === q || o.code.toLowerCase() === q,
    );
    if (exact) return select(exact);
    // Not a country: go back to the last valid choice.
    setQuery(countryName(code) ?? "");
    setTyped(false);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.min(i + 1, shown.length - 1));
        break;
      case "ArrowUp":
        e.preventDefault();
        if (!open) openList();
        else setActive((i) => Math.max(i - 1, 0));
        break;
      case "Home":
        if (open) {
          e.preventDefault();
          setActive(0);
        }
        break;
      case "End":
        if (open) {
          e.preventDefault();
          setActive(Math.max(shown.length - 1, 0));
        }
        break;
      case "Enter":
        if (open) {
          e.preventDefault();
          if (activeOption) select(activeOption);
          else commitTyped();
        }
        break;
      case "Escape":
        if (open) {
          e.preventDefault();
          setOpen(false);
        } else if (query) {
          e.preventDefault();
          select(null);
        }
        break;
      case "Tab":
        if (open && typed && activeOption) select(activeOption);
        break;
    }
  }

  const flag = countryFlag(code);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        Country
      </label>
      <div className="relative">
        {flag && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
          >
            {flag}
          </span>
        )}
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            activeOption ? `${listId}-${activeOption.code}` : undefined
          }
          aria-invalid={Boolean(error)}
          aria-describedby={fieldDescribedBy(hintId, error && errorId)}
          autoComplete="off"
          placeholder="Start typing…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setTyped(true);
            setActive(0);
            setOpen(true);
          }}
          onClick={() => (open ? setOpen(false) : openList())}
          onKeyDown={onKeyDown}
          onBlur={commitTyped}
          className={`${inputClass} ${flag ? "pl-11" : ""}`}
        />
        <input type="hidden" name="country" value={code} />
        <ul
          id={listId}
          role="listbox"
          aria-label="Countries"
          hidden={!open}
          className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-border bg-surface py-1 shadow-lg"
        >
          {shown.length === 0 ? (
            <li className="px-4 py-3 text-sm text-text-muted">
              No matching country
            </li>
          ) : (
            shown.map((o, i) => (
              <li
                key={o.code}
                id={`${listId}-${o.code}`}
                role="option"
                aria-selected={o.code === code}
                // mousedown (not click) so the input doesn't blur first
                onMouseDown={(e) => {
                  e.preventDefault();
                  select(o);
                }}
                onMouseMove={() => setActive(i)}
                className={`flex min-h-11 cursor-pointer items-center gap-3 px-4 text-sm ${
                  i === active ? "bg-bg text-text" : "text-text-muted"
                } ${o.code === code ? "font-semibold text-text" : ""}`}
              >
                <span aria-hidden="true">{countryFlag(o.code)}</span>
                {o.name}
              </li>
            ))
          )}
        </ul>
      </div>
      <p id={hintId} className="text-xs text-text-muted">
        {required ? "Required. " : "Optional. "}Type to search.
      </p>
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
