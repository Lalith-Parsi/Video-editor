export function initials(
  name: string | null | undefined,
  fallback: string,
): string {
  const source = (name ?? "").trim() || fallback;
  const parts = source.split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1
      ? parts[0][0] + parts[parts.length - 1][0]
      : source.slice(0, 2);
  return letters.toUpperCase();
}

export function formatUsd(cents: number | null | undefined): string | null {
  if (cents == null) return null;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function formatTurnaround(
  days: number | null | undefined,
): string | null {
  if (days == null) return null;
  if (days === 1) return "24h";
  if (days === 2) return "48h";
  if (days % 7 === 0) return `${days / 7} wk`;
  return `${days} days`;
}
