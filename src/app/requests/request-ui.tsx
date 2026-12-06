import type { Database } from "@/lib/supabase/database.types";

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
