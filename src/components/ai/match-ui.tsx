import { formatUsd } from "@/lib/format";

/** Small caption under a recommendation list. Never claims Claude wrote a rule-based reason. */
export function ReasonSourceCaption({
  source,
}: {
  source: "claude" | "cache" | "rules";
}) {
  const aiWritten = source === "claude" || source === "cache";
  return (
    <p className="mt-3 flex items-center gap-1.5 text-xs text-text-muted">
      <SparkIcon />
      {aiWritten ? "AI-written reasons" : "Matched by AI on your profile"}
    </p>
  );
}

export function SparkIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 17l.7 1.8 1.8.7-1.8.7L19 22l-.7-1.8-1.8-.7 1.8-.7z" />
    </svg>
  );
}

export function PinIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

/** "$500–$2,000", "From $500", "Up to $2,000" or null. */
export function formatBudgetRange(
  min: number | null | undefined,
  max: number | null | undefined,
): string | null {
  const lo = formatUsd(min);
  const hi = formatUsd(max);
  if (lo && hi) return lo === hi ? lo : `${lo}–${hi}`;
  if (lo) return `From ${lo}`;
  if (hi) return `Up to ${hi}`;
  return null;
}

export function trimText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function SectionHeading({ id, title }: { id: string; title: string }) {
  return (
    <h2
      id={id}
      className="flex items-center gap-2 font-display text-xl font-bold tracking-tight"
    >
      <span className="text-accent">
        <SparkIcon size={18} />
      </span>
      {title}
    </h2>
  );
}

export const listLayoutClass = {
  row: "-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]",
  grid: "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3",
} as const;

export const itemLayoutClass = {
  row: "w-72 shrink-0 snap-start",
  grid: "",
} as const;
