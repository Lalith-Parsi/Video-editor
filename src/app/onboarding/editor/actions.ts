"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/lib/auth";
import { screenText } from "@/lib/ai/features/moderation";
import { refreshTalentEmbedding } from "@/lib/ai/match";
import { createClient } from "@/lib/supabase/server";
import {
  editorProfileSchema,
  type EditorProfileFields,
} from "@/lib/validation/editor";

export type EditorFormState = {
  values: Record<string, string>;
  errors: Partial<Record<EditorProfileFields | "form", string>>;
};

export async function saveEditorProfile(
  _prev: EditorFormState,
  formData: FormData,
): Promise<EditorFormState> {
  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => !k.startsWith("$")) // skip Next.js internal action fields
      .map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );
  // multi-value checkbox field: keep every value, comma-joined
  values.secondaryDisciplines = formData
    .getAll("secondaryDisciplines")
    .filter((v): v is string => typeof v === "string")
    .join(",");

  const viewer = await requireViewer("/onboarding/editor");
  if (viewer.profile?.role !== "editor") redirect("/onboarding/role");

  const parsed = editorProfileSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: EditorFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as EditorProfileFields] = messages[0];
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

  const { error: nameError } = await supabase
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
    handle: d.handle,
    headline: d.headline,
    bio: d.bio || null,
    niches: d.niches,
    styles: d.styles,
    tools: d.tools,
    languages: d.languages,
    rate_min_cents: d.rate,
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
  if (error || nameError) {
    return {
      values,
      errors: { form: "We couldn't save your profile. Try again." },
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
