import Link from "next/link";
import { getViewer, nextPathFor } from "@/lib/auth";

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center justify-between px-6">
        <Link
          href="/"
          className="font-display text-xl font-bold tracking-tight"
        >
          Ritmo.ai
        </Link>
        <nav className="flex items-center gap-3 text-sm">{children}</nav>
      </div>
    </header>
  );
}

export function SiteHeaderFallback() {
  return <Shell />;
}

export async function SiteHeader() {
  const viewer = await getViewer();

  return (
    <Shell>
      {viewer ? (
        <>
          <Link
            href={
              viewer.editorHandle
                ? `/@${viewer.editorHandle}`
                : nextPathFor(viewer)
            }
            className="rounded-pill px-3 py-2 text-text-muted hover:text-text"
          >
            {viewer.editorHandle ? "My profile" : "Finish setup"}
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="min-h-10 rounded-pill border border-border px-4 font-semibold hover:border-text-muted"
            >
              Sign out
            </button>
          </form>
        </>
      ) : (
        <Link
          href="/login"
          className="flex min-h-10 items-center rounded-pill bg-accent px-4 font-bold text-on-accent"
        >
          Sign in
        </Link>
      )}
    </Shell>
  );
}
