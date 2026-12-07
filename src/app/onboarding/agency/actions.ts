"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { screenText } from "@/lib/ai/features/moderation";
import { refreshTalentEmbedding } from "@/lib/ai/match";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  agencyProfileSchema,
  type AgencyProfileFields,
} from "@/lib/validation/editor";

export type AgencyFormState = {
  values: Record<string, string>;
  errors: Partial<Record<AgencyProfileFields | "form", string>>;
};

/** Multi-value FormData fields, comma-joined before validation. */
const MULTI_FIELDS = [
  "secondaryDisciplines",
  "services",
  "otherCountries",
] as const;

export async function saveAgencyProfile(
  _prev: AgencyFormState,
  formData: FormData,
): Promise<AgencyFormState> {
  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => !k.startsWith("$")) // skip Next.js internal action fields
      .map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );
  for (const field of MULTI_FIELDS) {
    values[field] = formData
      .getAll(field)
      .filter((v): v is string => typeof v === "string")
      .join(",");
  }

  const viewer = await requireViewer("/onboarding/agency");
  if (viewer.profile?.role !== "agency") redirect("/onboarding/role");

  const parsed = agencyProfileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: AgencyFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as AgencyProfileFields] = messages[0];
    }
    return { values, errors };
  }

  const d = parsed.data;
  const supabase = await createClient();

  // Friendlier message than the unique-constraint error; the constraint still guards races.
  const { data: taken } = await supabase
    .from("editor_profiles")
    .select("user_id")
    .eq("handle", d.handle)
    .neq("user_id", viewer.user.id)
    .maybeSingle();
  if (taken)
    return { values, errors: { handle: "That handle is taken. Try another." } };

  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      name: d.name,
      country: d.country,
      city: d.city,
      timezone: d.timezone,
    })
    .eq("id", viewer.user.id);

  const { error } = await supabase.from("editor_profiles").upsert({
    user_id: viewer.user.id,
    kind: "agency",
    handle: d.handle,
    headline: d.headline,
    bio: d.bio || null,
    services: d.services,
    team_size: d.teamSize,
    budget_min_cents: d.budgetMin,
    budget_max_cents: d.budgetMax,
    // Cards, search and the hire sheet read "starting at" from rate_min_cents.
    rate_min_cents: d.budgetMin,
    website: d.website,
    other_countries: d.otherCountries.filter((c) => c !== d.country),
    niches: d.niches,
    languages: d.languages,
    turnaround_days: d.turnaroundDays,
    availability: d.availability,
    primary_discipline: d.primaryDiscipline,
    secondary_disciplines: d.secondaryDisciplines.filter(
      (s) => s !== d.primaryDiscipline,
    ),
  });

  if (error?.code === "23505") {
    return { values, errors: { handle: "That handle is taken. Try another." } };
  }
  if (error || profileError) {
    return {
      values,
      errors: { form: "We couldn't save your agency profile. Try again." },
    };
  }

  await supabase.from("events").insert({
    user_id: viewer.user.id,
    type: viewer.editorHandle
      ? "editor_profile_updated"
      : "editor_profile_created",
    target_id: d.handle,
  });

  await refreshTalentEmbedding(supabase, viewer.user.id);
  // Trust & safety: flag (never block) scammy or abusive profile text for review.
  await screenText({
    supabase,
    userId: viewer.user.id,
    subjectType: "profile",
    subjectId: viewer.user.id,
    text: [d.headline, d.bio].filter(Boolean).join("\n"),
  });

  revalidatePath("/", "layout");
  redirect(`/@${d.handle}`);
}
