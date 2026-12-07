import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AvatarUpload } from "@/components/avatar-upload";
import { isTalentRole } from "@/lib/agencies";
import { claudeAvailable } from "@/lib/ai/claude";
import { ruleCoach } from "@/lib/ai/features/profile-coach-rules";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BasicsForm } from "./basics-form";
import { CoachCard } from "./coach-card";
import { loadCoachInput } from "./coach-data";
import { DisciplinesForm } from "./disciplines-form";

export const metadata: Metadata = { title: "Profile settings" };

export default function ProfileSettingsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Profile settings
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        Your photo, name and location appear on your profile and in messages.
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
  const isCreator = profile?.role === "editor";
  const isAgency = profile?.role === "agency";
  const isTalent = isTalentRole(profile?.role);
  const isHirer = profile?.role === "hirer";

  const supabase = await createClient();
  const coach =
    isTalent && viewer.editorHandle
      ? await loadCoachInput(supabase, viewer.user.id)
      : null;
  const ep = coach
    ? {
        primary_discipline: coach.primaryDiscipline ?? "",
        secondary_disciplines: coach.secondaryDisciplines,
      }
    : null;

  return (
    <div className="flex flex-col gap-10">
      <section aria-labelledby="photo-heading" className="flex flex-col gap-4">
        <h2 id="photo-heading" className="font-display text-lg font-bold">
          {isAgency ? "Logo" : "Photo"}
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
          {isAgency ? "Agency name and HQ" : "About you"}
        </h2>
        <BasicsForm
          initial={{
            name: profile?.name ?? "",
            ...(isHirer ? { company: profile?.company ?? "" } : {}),
            country: profile?.country ?? "",
            city: profile?.city ?? "",
            timezone: profile?.timezone ?? "",
          }}
          showCompany={isHirer}
          countryRequired={isTalent}
        />
      </section>

      {ep && (
        <section
          aria-labelledby="disciplines-heading"
          className="flex flex-col gap-4"
        >
          <h2
            id="disciplines-heading"
            className="font-display text-lg font-bold"
          >
            Disciplines
          </h2>
          <DisciplinesForm
            initial={{
              primaryDiscipline: ep.primary_discipline,
              secondaryDisciplines: ep.secondary_disciplines.join(","),
            }}
          />
        </section>
      )}

      {coach && (
        <CoachCard
          aiAvailable={claudeAvailable()}
          initial={ruleCoach(coach)}
          current={{
            headline: coach.headline ?? "",
            bio: coach.bio ?? "",
            niches: coach.niches,
            styles: coach.styles,
            tools: coach.tools,
          }}
        />
      )}

      {isCreator && !viewer.editorHandle && (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">
          Finish{" "}
          <Link
            href="/onboarding/editor"
            className="font-semibold text-text underline"
          >
            setting up your creator profile
          </Link>{" "}
          to choose your disciplines, rates and niches.
        </p>
      )}

      {isAgency && !viewer.editorHandle && (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">
          Finish{" "}
          <Link
            href="/onboarding/agency"
            className="font-semibold text-text underline"
          >
            setting up your agency profile
          </Link>{" "}
          to list your services, team size and budget range.
        </p>
      )}

      {isAgency && viewer.editorHandle && (
        <section
          aria-labelledby="agency-heading"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6"
        >
          <h2 id="agency-heading" className="font-display text-lg font-bold">
            Agency profile
          </h2>
          <p className="text-sm text-text-muted">
            Services, team size, budget range, other countries, website and
            availability live on your agency profile.
          </p>
          <Link
            href="/onboarding/agency"
            className="inline-flex min-h-11 w-fit items-center justify-center rounded-pill border border-border px-5 text-sm font-semibold hover:border-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Edit agency profile
          </Link>
        </section>
      )}

      {isCreator && viewer.editorHandle && (
        <section
          aria-labelledby="editor-heading"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-6"
        >
          <h2 id="editor-heading" className="font-display text-lg font-bold">
            Creator profile
          </h2>
          <p className="text-sm text-text-muted">
            Headline, rates, niches and availability live on your creator
            profile.
          </p>
          <Link
            href="/onboarding/editor"
            className="inline-flex min-h-11 w-fit items-center justify-center rounded-pill border border-border px-5 text-sm font-semibold hover:border-text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Edit creator profile
          </Link>
        </section>
      )}
    </div>
  );
}
