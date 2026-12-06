import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer, nextPathFor } from "@/lib/auth";
import { googleAuthEnabled } from "@/lib/env";
import { safeNextPath } from "@/lib/request-origin";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

const ERRORS: Record<string, string> = {
  link_invalid:
    "That sign-in link is invalid or has expired. Request a new one.",
  google_disabled: "Google sign-in isn't available yet.",
  google_failed: "Google sign-in failed. Try again or use email.",
};

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <section className="w-full max-w-md rounded-xl border border-border bg-surface p-8">
        <h1 className="font-display text-3xl font-bold tracking-tight">
          Sign in
        </h1>
        <p className="mt-2 mb-6 text-text-muted">
          Creators show their reels. Hirers find the right editor, animator,
          illustrator or 3D artist, anywhere. No password needed.
        </p>
        <Suspense
          fallback={<div className="h-36 animate-pulse rounded-md bg-bg/60" />}
        >
          <LoginBody searchParams={searchParams} />
        </Suspense>
      </section>
    </main>
  );
}

async function LoginBody({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const params = await searchParams;
  const next = safeNextPath(
    typeof params.next === "string" ? params.next : null,
  );
  const error =
    typeof params.error === "string" ? ERRORS[params.error] : undefined;

  const viewer = await getViewer();
  if (viewer) redirect(next ?? nextPathFor(viewer));

  return (
    <>
      {error && (
        <p
          role="alert"
          className="mb-4 rounded-md border border-danger/40 px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      )}
      <LoginForm next={next} google={googleAuthEnabled()} />
    </>
  );
}
