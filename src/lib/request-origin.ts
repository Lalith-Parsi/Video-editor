import "server-only";
import { headers } from "next/headers";

/** The origin the visitor is using (e.g. http://127.0.0.1:3000), for auth redirect URLs. */
export async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "127.0.0.1:3000";
  const proto =
    h.get("x-forwarded-proto") ??
    (host.startsWith("localhost") || host.startsWith("127.")
      ? "http"
      : "https");
  return `${proto}://${host}`;
}

/** Only allow same-site relative paths as post-login destinations. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  ) {
    return null;
  }
  return next;
}
