"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  cityField,
  countryField,
  timezoneField,
} from "@/lib/validation/editor";

const hirerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your name.")
    .max(80, "Keep your name under 80 characters."),
  company: z
    .string()
    .trim()
    .max(80, "Keep the company name under 80 characters.")
    .transform((v) => v || null),
  country: countryField(false),
  city: cityField,
  timezone: timezoneField,
});

type HirerFields = keyof z.input<typeof hirerSchema>;

export type HirerFormState = {
  values: Record<string, string>;
  errors: Partial<Record<HirerFields | "form", string>>;
};

export async function saveHirerProfile(
  _prev: HirerFormState,
  formData: FormData,
): Promise<HirerFormState> {
  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => !k.startsWith("$")) // skip Next.js internal action fields
      .map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );

  const viewer = await requireViewer("/onboarding/hirer");
  if (!viewer.profile?.role) redirect("/onboarding/role");
  if (viewer.profile.role !== "hirer") redirect("/onboarding/editor");

  const parsed = hirerSchema.safeParse({
    name: values.name ?? "",
    company: values.company ?? "",
    country: values.country ?? "",
    city: values.city ?? "",
    timezone: values.timezone ?? "",
  });
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: HirerFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as HirerFields] = messages[0];
    }
    return { values, errors };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update(parsed.data)
    .eq("id", viewer.user.id);
  if (error) {
    return {
      values,
      errors: { form: "We couldn't save your details. Try again." },
    };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding/needs");
}
