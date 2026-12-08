import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { NavLinks } from "@/components/nav-links";
import { isTalentRole } from "@/lib/agencies";
import { getViewer, nextPathFor } from "@/lib/auth";

function Shell({ children }: { children?: React.ReactNode }) {
  return (
    <header className="border-b border-border">
      <div className="mx-auto flex min-h-16 w-full max-w-5xl flex-wrap items-center justify-between gap-x-4 px-6 py-2">
        <Link
          href="/"
          aria-label="Ritmo.ai home"
          className="flex items-center font-display text-[26px] font-extrabold leading-none tracking-[-0.025em]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static logo */}
          <img
            src="/rhythm-knot.png"
            alt=""
            width={24}
            height={29}
            className="mr-1.5 h-[1.1em] w-auto"
          />
          ritmo<small className="mt-[0.5em] text-[0.43em] tracking-[-0.02em]">.ai</small>
        </Link>
        <nav
          aria-label="Main"
          className="flex flex-wrap items-center gap-1 text-sm"
        >
          {children}
        </nav>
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
      <NavLinks
        role={viewer?.profile?.role}
        hasEditorProfile={Boolean(viewer?.editorHandle)}
        signedIn={Boolean(viewer)}
      />
      {viewer ? (
        <>
          {(!viewer.profile?.role ||
            (isTalentRole(viewer.profile.role) && !viewer.editorHandle) ||
            (viewer.profile.role === "hirer" && !viewer.profile.name)) && (
            <Link
              href={nextPathFor(viewer)}
              className="flex min-h-11 items-center rounded-pill px-3 font-semibold text-accent"
            >
              Finish setup
            </Link>
          )}
          <Link
            href={
              viewer.editorHandle
                ? `/@${viewer.editorHandle}`
                : "/settings/profile"
            }
            aria-label={viewer.editorHandle ? "My profile" : "Profile settings"}
            className="ml-1 flex min-h-11 items-center"
          >
            <Avatar
              name={viewer.profile?.name ?? null}
              fallback={viewer.user.email ?? "?"}
              url={viewer.profile?.avatar_url}
              size={32}
            />
          </Link>
          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="ml-1 min-h-10 rounded-pill border border-border px-4 font-semibold hover:border-text-muted"
            >
              Sign out
            </button>
          </form>
        </>
      ) : (
        <Link
          href="/login"
          className="ml-2 flex min-h-10 items-center rounded-pill bg-accent px-4 font-bold text-on-accent"
        >
          Sign in
        </Link>
      )}
    </Shell>
  );
}
