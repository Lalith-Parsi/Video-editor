"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isTalentRole } from "@/lib/agencies";
import { refreshTalentEmbedding } from "@/lib/ai/match";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  cityField,
  countryField,
  primaryDisciplineField,
  secondaryDisciplinesField,
  timezoneField,
} from "@/lib/validation/editor";

const AVATAR_PATH = /^[0-9a-f-]{36}\/avatar-[0-9a-f-]{36}\.(webp|jpg)$/i;

export type SaveAvatarResult =
  { ok: true; avatarUrl: string | null } | { ok: false; error: string };

/** Saves a just-uploaded avatar path (or null to remove) and deletes the previous stored object. */
export async function saveAvatar(
  path: string | null,
): Promise<SaveAvatarResult> {
  const viewer = await requireViewer("/settings/profile");
  const userId = viewer.user.id;

  if (
    path !== null &&
    (typeof path !== "string" ||
      !path.startsWith(`${userId}/`) ||
      !AVATAR_PATH.test(path))
  ) {
    return { ok: false, error: "That photo couldn't be saved. Try again." };
  }

  const supabase = await createClient();
  const previous = viewer.profile?.avatar_url ?? null;

  const { error } = await supabase
    .from("profiles")
    .update({ avatar_url: path })
    .eq("id", userId);
  if (error) {
    return { ok: false, error: "We couldn't save your photo. Try again." };
  }

  // Only clean up objects we own; absolute URLs (e.g. from Google) aren't in storage.
  if (previous && previous !== path && previous.startsWith(`${userId}/`)) {
    await supabase.storage.from("avatars").remove([previous]);
  }

  revalidatePath("/", "layout");
  return { ok: true, avatarUrl: path };
}

const basicsSchema = (countryRequired: boolean) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, "Enter your name.")
      .max(80, "Keep it under 80 characters."),
    company: z
      .string()
      .trim()
      .max(80, "Keep it under 80 characters.")
      .transform((v) => v || null),
    country: countryField(countryRequired),
    city: cityField,
    timezone: timezoneField,
  });

type BasicsFields = keyof z.input<ReturnType<typeof basicsSchema>>;

export type ProfileBasicsState = {
  values: Record<string, string>;
  errors: Partial<Record<BasicsFields | "form", string>>;
  saved?: boolean;
};

/** Name, company and location. Company is only written when the form sent it (hirers). */
export async function updateProfileBasics(
  _prev: ProfileBasicsState,
  formData: FormData,
): Promise<ProfileBasicsState> {
  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => !k.startsWith("$")) // skip Next.js internal action fields
      .map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );

  const viewer = await requireViewer("/settings/profile");
  const hasCompany = formData.has("company");

  // Creators and agencies need a country (hirers browse by it); it's optional for hirers.
  const isTalent = isTalentRole(viewer.profile?.role);
  const parsed = basicsSchema(isTalent).safeParse({
    name: values.name ?? "",
    company: values.company ?? "",
    country: values.country ?? "",
    city: values.city ?? "",
    timezone: values.timezone ?? "",
  });
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: ProfileBasicsState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as BasicsFields] = messages[0];
    }
    return { values, errors };
  }

  const d = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      name: d.name,
      country: d.country,
      city: d.city,
      timezone: d.timezone,
      ...(hasCompany ? { company: d.company } : {}),
    })
    .eq("id", viewer.user.id);
  if (error) {
    return {
      values,
      errors: { form: "We couldn't save your changes. Try again." },
    };
  }

  if (isTalent && viewer.editorHandle) {
    await refreshTalentEmbedding(supabase, viewer.user.id);
  }

  revalidatePath("/", "layout");
  return {
    values: {
      name: d.name,
      ...(hasCompany ? { company: d.company ?? "" } : {}),
      country: d.country ?? "",
      city: d.city ?? "",
      timezone: d.timezone ?? "",
    },
    errors: {},
    saved: true,
  };
}

const disciplinesSchema = z.object({
  primaryDiscipline: primaryDisciplineField,
  secondaryDisciplines: secondaryDisciplinesField,
});

type DisciplinesFields = keyof z.input<typeof disciplinesSchema>;

export type DisciplinesState = {
  values: { primaryDiscipline: string; secondaryDisciplines: string };
  errors: Partial<Record<DisciplinesFields | "form", string>>;
  saved?: boolean;
};

/** Creators and agencies: primary + secondary disciplines on editor_profiles. */
export async function updateDisciplines(
  _prev: DisciplinesState,
  formData: FormData,
): Promise<DisciplinesState> {
  const primary = formData.get("primaryDiscipline");
  const values = {
    primaryDiscipline: typeof primary === "string" ? primary : "",
    secondaryDisciplines: formData
      .getAll("secondaryDisciplines")
      .filter((v): v is string => typeof v === "string")
      .join(","),
  };

  const viewer = await requireViewer("/settings/profile");
  if (!isTalentRole(viewer.profile?.role) || !viewer.editorHandle) {
    return {
      values,
      errors: { form: "Set up your profile first." },
    };
  }

  const parsed = disciplinesSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: DisciplinesState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as DisciplinesFields] = messages[0];
    }
    return { values, errors };
  }

  const { primaryDiscipline, secondaryDisciplines } = parsed.data;
  const secondaries = secondaryDisciplines.filter(
    (s) => s !== primaryDiscipline,
  );
  const supabase = await createClient();
  const { error } = await supabase
    .from("editor_profiles")
    .update({
      primary_discipline: primaryDiscipline,
      secondary_disciplines: secondaries,
    })
    .eq("user_id", viewer.user.id);
  if (error) {
    return {
      values,
      errors: { form: "We couldn't save your disciplines. Try again." },
    };
  }

  await refreshTalentEmbedding(supabase, viewer.user.id);

  revalidatePath("/", "layout");
  return {
    values: {
      primaryDiscipline,
      secondaryDisciplines: secondaries.join(","),
    },
    errors: {},
    saved: true,
  };
}
