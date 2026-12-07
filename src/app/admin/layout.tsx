import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AdminLink } from "./admin-link";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

/** Admin area shell. Each page checks the admin role itself (non-admins get a 404). */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <nav
        aria-label="Admin"
        className="mx-auto flex w-full max-w-4xl items-center gap-2 px-6 pt-6"
      >
        {/* Renders only for admins */}
        <Suspense fallback={null}>
          <AdminLink className="flex min-h-11 items-center rounded-pill border border-border px-4 text-sm font-semibold hover:border-text-muted" />
        </Suspense>
        <Link
          href="/admin/feedback"
          className="flex min-h-11 items-center rounded-pill border border-border px-4 text-sm font-semibold hover:border-text-muted"
        >
          Feedback
        </Link>
      </nav>
      {children}
    </div>
  );
}
