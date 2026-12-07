import Form from "next/form";
import Link from "next/link";
import { MAX_SEARCH_LENGTH } from "@/lib/ai/features/smart-search-rules";
import type { SearchMode } from "./search";

/**
 * Search box at the top of /explore (`?q=`). When a search is active it shows what was
 * understood as removable chips, and a caption saying which kind of search ran.
 */
export function SearchBar({
  q,
  hidden,
  chips,
  clearHref,
  mode,
  parser,
}: {
  q: string | null;
  /** params kept on submit (e.g. kind=agency) */
  hidden: Record<string, string>;
  /** parsed filters, each with the URL that removes it */
  chips: { key: string; label: string; href: string }[];
  /** URL without the search */
  clearHref: string;
  mode: SearchMode | null;
  parser: "claude" | "rules" | null;
}) {
  return (
    <div className="flex flex-col gap-2 border-b border-border px-4 py-2">
      <Form
        action="/explore"
        scroll={false}
        role="search"
        className="flex items-center gap-2"
      >
        {Object.entries(hidden).map(([name, v]) => (
          <input key={name} type="hidden" name={name} value={v} />
        ))}
        <label htmlFor="explore-q" className="sr-only">
          Search creators and agencies
        </label>
        <div className="flex min-h-11 flex-1 items-center gap-2 rounded-pill border border-border bg-bg px-4 focus-within:border-accent">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="shrink-0 text-text-muted"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            // remount when the search changes so the box shows the current q
            key={q ?? ""}
            id="explore-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            maxLength={MAX_SEARCH_LENGTH}
            placeholder="Try “Spanish-speaking 3D artist under $200”"
            enterKeyHint="search"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent py-2 text-sm text-text placeholder:text-text-muted/70 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="min-h-11 shrink-0 rounded-pill bg-accent px-4 text-sm font-bold text-on-accent"
        >
          Search
        </button>
      </Form>

      {q && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.length > 0 && (
            <ul
              aria-label="What we understood"
              className="flex flex-wrap gap-2"
            >
              {chips.map((c) => (
                <li key={c.key}>
                  <Link
                    href={c.href}
                    scroll={false}
                    aria-label={`Remove ${c.label}`}
                    className="flex min-h-9 items-center gap-1.5 rounded-pill border border-accent px-3 text-xs font-semibold text-text hover:bg-surface"
                  >
                    <span className="max-w-64 truncate">{c.label}</span>
                    <svg
                      width="12"
                      height="12"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-text-muted">
            <SearchCaption mode={mode} parser={parser} />
            {" · "}
            <Link href={clearHref} scroll={false} className="underline">
              Clear search
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}

function SearchCaption({
  mode,
  parser,
}: {
  mode: SearchMode | null;
  parser: "claude" | "rules" | null;
}) {
  const read = parser === "claude" ? "filters read by Claude" : null;
  if (mode?.kind === "smart")
    return (
      <>
        <strong className="font-semibold text-text">Smart search</strong>:
        ranked by meaning{read ? `, ${read}` : ""}
      </>
    );
  const why =
    mode?.why === "signed_out"
      ? "filters and keyword matches; sign in for smart search"
      : mode?.why === "unavailable"
        ? "filters and keyword matches; smart ranking is unavailable right now"
        : "filters only";
  return (
    <>
      <strong className="font-semibold text-text">Keyword search</strong>: {why}
      {read ? `, ${read}` : ""}
    </>
  );
}
