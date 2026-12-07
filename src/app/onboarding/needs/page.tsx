import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { NeedsForm } from "./needs-form";

export const metadata: Metadata = { title: "What are you hiring for?" };

export default function NeedsPage() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-12">
      <h1 className="font-display text-3xl font-bold tracking-tight">
        What are you hiring for?
      </h1>
      <p className="mt-2 mb-10 text-text-muted">
        We use this to match you with creators and agencies whose work fits. You
        can change it any time.
      </p>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-surface" />}
      >
        <NeedsFormLoader />
      </Suspense>
    </main>
  );
}

const dollarsOf = (cents: number | null) =>
  cents == null ? "" : String(Math.round(cents / 100));

async function NeedsFormLoader() {
  const viewer = await requireViewer("/onboarding/needs");
  if (!viewer.profile?.role) redirect("/onboarding/role");
  if (viewer.profile.role !== "hirer") redirect("/recommendations");

  const supabase = await createClient();
  const { data: needs } = await supabase
    .from("hirer_needs")
    .select(
      "description, disciplines, talent_kind, budget_min_cents, budget_max_cents, share_with_creators",
    )
    .eq("hirer_id", viewer.user.id)
    .maybeSingle();

  return (
    <NeedsForm
      initial={{
        description: needs?.description ?? "",
        talentKind: needs?.talent_kind ?? "any",
        disciplines: needs?.disciplines ?? [],
        budgetMin: dollarsOf(needs?.budget_min_cents ?? null),
        budgetMax: dollarsOf(needs?.budget_max_cents ?? null),
        shareWithCreators: needs?.share_with_creators ?? true,
      }}
    />
  );
}
