"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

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

const basicsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(80, "Keep it under 80 characters."),
  country: z
    .string()
    .trim()
    .max(56, "Keep it under 56 characters.")
    .transform((v) => v || null),
});

type BasicsFields = keyof z.input<typeof basicsSchema>;

export type ProfileBasicsState = {
  values: Record<string, string>;
  errors: Partial<Record<BasicsFields | "form", string>>;
  saved?: boolean;
};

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

  const parsed = basicsSchema.safeParse({
    name: values.name ?? "",
    country: values.country ?? "",
  });
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: ProfileBasicsState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as BasicsFields] = messages[0];
    }
    return { values, errors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ name: parsed.data.name, country: parsed.data.country })
    .eq("id", viewer.user.id);
  if (error) {
    return {
      values,
      errors: { form: "We couldn't save your changes. Try again." },
    };
  }

  revalidatePath("/", "layout");
  return {
    values: { name: parsed.data.name, country: parsed.data.country ?? "" },
    errors: {},
    saved: true,
  };
}
