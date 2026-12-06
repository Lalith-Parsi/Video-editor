import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AvatarUpload } from "@/components/avatar-upload";
import { requireViewer } from "@/lib/auth";
import { BasicsForm } from "./basics-form";

export const metadata: Metadata = { title: "Profile settings" };

export default function ProfileSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Profile settings
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        Your photo and name appear on your profile and in messages.
      </p>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-surface" />}
      >
        <ProfileSettings />
      </Suspense>
    </main>
  );
}

async function ProfileSettings() {
  const viewer = await requireViewer("/settings/profile");
  const profile = viewer.profile;
  const fallback = viewer.user.email ?? "?";

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="photo-heading" className="flex flex-col gap-4">
        <h2 id="photo-heading" className="font-display text-lg font-bold">
          Photo
        </h2>
        <AvatarUpload
          userId={viewer.user.id}
          name={profile?.name ?? null}
          fallback={fallback}
          avatarUrl={profile?.avatar_url ?? null}
        />
      </section>

      <section aria-labelledby="basics-heading" className="flex flex-col gap-4">
        <h2 id="basics-heading" className="font-display text-lg font-bold">
          About you
        </h2>
        <BasicsForm
          initial={{
            name: profile?.name ?? "",
            country: profile?.country ?? "",
          }}
        />
      </section>

      {profile?.role === "editor" && viewer.editorHandle && (
        <section
          aria-labelledby="editor-heading"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6"
        >
          <h2 id="editor-heading" className="font-display text-lg font-bold">
            Editor profile
          </h2>
          <p className="text-sm text-text-muted">
            Headline, rates, niches and availability live on your editor
            profile.
          </p>
          <Link
            href="/onboarding/editor"
            className="inline-flex min-h-11 w-fit items-center justify-center rounded-pill border border-border px-5 text-sm font-semibold hover:border-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Edit editor profile
          </Link>
        </section>
      )}
    </div>
  );
}
