import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { HirerForm } from "./hirer-form";

export const metadata: Metadata = { title: "Tell creators who you are" };

export default function HirerOnboardingPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        Tell creators who you are
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        Creators see this when you send a brief. You can change it any time.
      </p>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-surface" />}
      >
        <HirerFormLoader />
      </Suspense>
    </main>
  );
}

async function HirerFormLoader() {
  const viewer = await requireViewer("/onboarding/hirer");
  if (!viewer.profile?.role) redirect("/onboarding/role");
  if (viewer.profile.role !== "hirer") redirect("/onboarding/editor");

  return (
    <HirerForm
      initial={{
        name: viewer.profile.name ?? "",
        company: viewer.profile.company ?? "",
        country: viewer.profile.country ?? "",
        city: viewer.profile.city ?? "",
        timezone: viewer.profile.timezone ?? "",
      }}
    />
  );
}
