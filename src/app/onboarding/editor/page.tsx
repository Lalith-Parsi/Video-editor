import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AvatarUpload } from "@/components/avatar-upload";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EditorForm } from "./editor-form";

export const metadata: Metadata = { title: "Set up your creator profile" };

export default function EditorOnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Set up your creator profile
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        This is what hirers see next to your reels. You can change it any time.
      </p>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-surface" />}
      >
        <EditorFormLoader />
      </Suspense>
    </main>
  );
}

async function EditorFormLoader() {
  const viewer = await requireViewer("/onboarding/editor");
  if (!viewer.profile?.role) redirect("/onboarding/role");
  if (viewer.profile.role === "agency") redirect("/onboarding/agency");
  if (viewer.profile.role !== "editor") redirect("/");

  const supabase = await createClient();
  const { data: ep } = await supabase
    .from("editor_profiles")
    .select("*")
    .eq("user_id", viewer.user.id)
    .maybeSingle();

  const initial: Record<string, string> = {
    name: viewer.profile.name ?? "",
    handle: ep?.handle ?? "",
    headline: ep?.headline ?? "",
    bio: ep?.bio ?? "",
    niches: ep?.niches.join(", ") ?? "",
    styles: ep?.styles.join(", ") ?? "",
    tools: ep?.tools.join(", ") ?? "",
    languages: ep?.languages.join(", ") ?? "",
    rate: ep?.rate_min_cents != null ? String(ep.rate_min_cents / 100) : "",
    turnaroundDays:
      ep?.turnaround_days != null ? String(ep.turnaround_days) : "",
    availability: ep?.availability ?? "",
    primaryDiscipline: ep?.primary_discipline ?? "",
    secondaryDisciplines: ep?.secondary_disciplines.join(",") ?? "",
    country: viewer.profile.country ?? "",
    city: viewer.profile.city ?? "",
    timezone: viewer.profile.timezone ?? "",
  };

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="photo-heading" className="flex flex-col gap-4">
        <h2 id="photo-heading" className="font-display text-lg font-bold">
          Profile photo
        </h2>
        <AvatarUpload
          userId={viewer.user.id}
          name={viewer.profile.name}
          fallback={viewer.user.email ?? "?"}
          avatarUrl={viewer.profile.avatar_url}
        />
      </section>
      <EditorForm initial={initial} isEdit={Boolean(ep)} />
    </div>
  );
}
