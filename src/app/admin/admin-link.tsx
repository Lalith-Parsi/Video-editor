import Link from "next/link";
import { isAdmin } from "./guard";

/**
 * "Admin" link, rendered only for admins (null for everyone else). Reads the session, so place it
 * inside a <Suspense> boundary, e.g. next to other signed-in navigation.
 */
export async function AdminLink({ className }: { className?: string }) {
  if (!(await isAdmin())) return null;
  return (
    <Link
      href="/admin/flags"
      className={
        className ??
        "flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-text-muted hover:text-text"
      }
    >
      Admin
    </Link>
  );
}
