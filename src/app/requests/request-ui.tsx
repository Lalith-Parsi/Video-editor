import type { Database } from "@/lib/supabase/database.types";
import { serviceLabel } from "@/lib/agencies";
import { formatUsd } from "@/lib/format";

export type HireStatus = Database["public"]["Enums"]["hire_status"];

const STATUS: Record<HireStatus, { label: string; className: string }> = {
  new: { label: "New", className: "border-accent/50 text-accent" },
  accepted: { label: "Accepted", className: "border-success/50 text-success" },
  declined: { label: "Declined", className: "border-danger/50 text-danger" },
  withdrawn: { label: "Withdrawn", className: "border-border text-text-muted" },
};

export function StatusBadge({ status }: { status: HireStatus }) {
  const s = STATUS[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-pill border px-2.5 py-0.5 text-xs font-semibold ${s.className}`}
    >
      {s.label}
    </span>
  );
}

/** "Dec 6, 2026" for a YYYY-MM-DD date (rendered in UTC so the day never shifts). */
export function formatDate(date: string | null): string | null {
  if (!date) return null;
  const d = new Date(date.length === 10 ? `${date}T00:00:00Z` : date);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}

/** "$2,000–$5,000", "From $2,000", "Up to $5,000" or null. */
export function formatBudgetRange(
  minCents: number | null | undefined,
  maxCents: number | null | undefined,
): string | null {
  const min = formatUsd(minCents);
  const max = formatUsd(maxCents);
  if (min && max) return min === max ? min : `${min}–${max}`;
  if (min) return `From ${min}`;
  if (max) return `Up to ${max}`;
  return null;
}

/** Small "Agency" pill shown next to agency names. */
export function AgencyBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-pill border border-accent/50 px-2 py-0.5 text-xs font-semibold text-accent ${className}`}
    >
      Agency
    </span>
  );
}

/** Scope and services of an agency project request. */
export function AgencyProject({
  scope,
  services,
  clampScope = false,
}: {
  scope: string | null;
  services: string[];
  clampScope?: boolean;
}) {
  if (!scope && services.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {scope && (
        <div className="flex flex-col gap-0.5">
          <p className="text-xs text-text-muted">Project scope</p>
          <p
            className={`font-semibold whitespace-pre-line ${clampScope ? "line-clamp-3" : ""}`}
          >
            {scope}
          </p>
        </div>
      )}
      {services.length > 0 && (
        <ul aria-label="Services needed" className="flex flex-wrap gap-1.5">
          {services.map((s) => (
            <li
              key={s}
              className="rounded-pill border border-border px-2.5 py-1 text-xs font-semibold"
            >
              {serviceLabel(s)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The recipient's written reply to a request, shown to both sides. */
export function ReplyNote({
  label,
  reply,
  repliedAt,
}: {
  label: string;
  reply: string;
  repliedAt: string | null;
}) {
  const when = formatDate(repliedAt);
  return (
    <div className="flex flex-col gap-1 rounded-md border-l-2 border-accent bg-bg px-4 py-3">
      <p className="text-xs text-text-muted">
        {label}
        {when ? ` · ${when}` : ""}
      </p>
      <p className="whitespace-pre-line">{reply}</p>
    </div>
  );
}
