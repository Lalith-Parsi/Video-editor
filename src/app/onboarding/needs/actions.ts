"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { saveHirerNeeds } from "@/lib/ai/match";
import { requireViewer } from "@/lib/auth";
import { DISCIPLINE_SLUGS } from "@/lib/disciplines";
import { createClient } from "@/lib/supabase/server";

const MAX_BUDGET_USD = 1_000_000;

/** "" -> null, "1,500" / "$1500" -> 150000 cents. */
const dollars = z.string().transform((v, ctx) => {
  const clean = v.replace(/[$,\s]/g, "");
  if (!clean) return null;
  const n = Number(clean);
  if (!Number.isInteger(n) || n < 0) {
    ctx.addIssue({
      code: "custom",
      message: "Enter a whole number of dollars.",
    });
    return z.NEVER;
  }
  if (n > MAX_BUDGET_USD) {
    ctx.addIssue({
      code: "custom",
      message: "Keep the budget under $1,000,000.",
    });
    return z.NEVER;
  }
  return n * 100;
});

const needsSchema = z
  .object({
    description: z
      .string()
      .trim()
      .min(10, "Describe what you're hiring for in at least 10 characters.")
      .max(2000, "Keep it under 2,000 characters."),
    talentKind: z.enum(["creator", "agency", "any"], {
      error: "Choose who you'd like to hire.",
    }),
    disciplines: z.array(z.enum(DISCIPLINE_SLUGS)).max(5),
    budgetMin: dollars,
    budgetMax: dollars,
    shareWithCreators: z.boolean(),
  })
  .refine(
    (v) =>
      v.budgetMin == null || v.budgetMax == null || v.budgetMin <= v.budgetMax,
    {
      path: ["budgetMax"],
      message: "The maximum should be at least the minimum.",
    },
  );

type NeedsFields = keyof z.input<typeof needsSchema>;

export type NeedsFormState = {
  values: {
    description: string;
    talentKind: string;
    disciplines: string[];
    budgetMin: string;
    budgetMax: string;
    shareWithCreators: boolean;
  };
  errors: Partial<Record<NeedsFields | "form", string>>;
};

export async function saveNeeds(
  _prev: NeedsFormState,
  formData: FormData,
): Promise<NeedsFormState> {
  const str = (key: string) => {
    const v = formData.get(key);
    return typeof v === "string" ? v : "";
  };
  const values: NeedsFormState["values"] = {
    description: str("description"),
    talentKind: str("talentKind") || "any",
    disciplines: formData
      .getAll("disciplines")
      .filter((v): v is string => typeof v === "string"),
    budgetMin: str("budgetMin"),
    budgetMax: str("budgetMax"),
    shareWithCreators: formData.get("shareWithCreators") === "on",
  };

  const viewer = await requireViewer("/onboarding/needs");
  if (!viewer.profile?.role) redirect("/onboarding/role");
  if (viewer.profile.role !== "hirer") redirect("/recommendations");

  const parsed = needsSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: NeedsFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as NeedsFields] = messages[0];
    }
    return { values, errors };
  }

  const supabase = await createClient();
  const result = await saveHirerNeeds(supabase, viewer.user.id, {
    description: parsed.data.description,
    disciplines: [...new Set(parsed.data.disciplines)],
    talentKind: parsed.data.talentKind,
    budgetMinCents: parsed.data.budgetMin,
    budgetMaxCents: parsed.data.budgetMax,
    shareWithCreators: parsed.data.shareWithCreators,
  });
  if (!result.ok) {
    return {
      values,
      errors: { form: "We couldn't save that. Try again." },
    };
  }

  revalidatePath("/", "layout");
  redirect("/onboarding/suggestions");
}
