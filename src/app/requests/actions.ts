"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { DISCIPLINE_SLUGS, disciplineLabel } from "@/lib/disciplines";
import { logEvent } from "@/lib/events";
import { formatUsd } from "@/lib/format";
import { notifyEditorOfHireRequest } from "@/lib/notify";
import { requestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const hireRequestSchema = z.object({
  editorId: z.guid("Unknown creator."),
  discipline: z.preprocess(
    emptyToUndefined,
    z
      .enum(DISCIPLINE_SLUGS, { error: "Pick what kind of creator you need." })
      .optional(),
  ),
  package: z
    .string()
    .trim()
    .max(120, "Keep this under 120 characters.")
    .optional()
    .default(""),
  budget: z
    .preprocess(
      emptyToUndefined,
      z.coerce
        .number({ error: "Enter a budget in US dollars." })
        .min(1, "Enter a budget of at least $1.")
        .max(1_000_000, "That budget looks too high.")
        .optional(),
    )
    .transform((d) => (d == null ? null : Math.round(d * 100))),
  deadline: z.preprocess(
    emptyToUndefined,
    z.iso
      .date("Pick a valid date.")
      .refine(
        // a day of slack so "today" in any time zone passes
        (d) =>
          d >= new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
        "Pick a date that isn't in the past.",
      )
      .optional(),
  ),
  message: z
    .string({ error: "Tell the creator about your project." })
    .trim()
    .min(1, "Tell the creator about your project.")
    .max(4000, "Keep the brief under 4,000 characters."),
  footageUrl: z.preprocess(
    emptyToUndefined,
    z
      .url({
        protocol: /^https?$/,
        error: "Enter a full link starting with https://",
      })
      .max(2000, "That link is too long.")
      .optional(),
  ),
});

export type HireFields = keyof z.input<typeof hireRequestSchema>;

export type HireFormState = {
  status: "idle" | "error" | "success";
  values: Record<string, string>;
  errors: Partial<Record<HireFields | "form", string>>;
  editorName?: string;
};

export async function sendHireRequest(
  _prev: HireFormState,
  formData: FormData,
): Promise<HireFormState> {
  const values = Object.fromEntries(
    [...formData.entries()]
      .filter(([k]) => !k.startsWith("$")) // skip Next.js internal action fields
      .map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );

  const viewer = await getViewer();
  if (!viewer) {
    return {
      status: "error",
      values,
      errors: { form: "Sign in to send a hire request." },
    };
  }

  const parsed = hireRequestSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error).fieldErrors;
    const errors: HireFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as HireFields] = messages[0];
    }
    return { status: "error", values, errors };
  }
  const d = parsed.data;

  if (d.editorId === viewer.user.id) {
    return {
      status: "error",
      values,
      errors: { form: "You can't send a hire request to yourself." },
    };
  }

  const supabase = await createClient();
  const { data: editor } = await supabase
    .from("editor_profiles")
    .select(
      "user_id, handle, primary_discipline, profiles!editor_profiles_user_id_fkey(name)",
    )
    .eq("user_id", d.editorId)
    .maybeSingle();
  if (!editor) {
    return {
      status: "error",
      values,
      errors: { form: "That creator isn't available any more." },
    };
  }
  const editorName = editor.profiles?.name ?? `@${editor.handle}`;
  const discipline = d.discipline ?? editor.primary_discipline;

  const { data: inserted, error } = await supabase
    .from("hire_requests")
    .insert({
      hirer_id: viewer.user.id,
      editor_id: d.editorId,
      discipline,
      package: d.package || null,
      budget_cents: d.budget,
      deadline: d.deadline ?? null,
      message: d.message,
      footage_url: d.footageUrl ?? null,
    })
    .select("id")
    .single();
  if (error || !inserted) {
    return {
      status: "error",
      values,
      errors: { form: "We couldn't send your request. Try again." },
    };
  }

  await logEvent("hire_request", inserted.id);

  // Email the editor. Best-effort: the in-app inbox works even if this fails.
  try {
    const { data: to } = await supabase.rpc("hire_request_editor_email", {
      request_id: inserted.id,
    });
    if (to) {
      const { data: hirer } = await supabase
        .from("profiles")
        .select("name, company")
        .eq("id", viewer.user.id)
        .maybeSingle();
      await notifyEditorOfHireRequest({
        to,
        editorName: editorName.split(" ")[0],
        hirerName: hirer?.name ?? viewer.profile?.name ?? null,
        hirerCompany: hirer?.company ?? null,
        discipline: disciplineLabel(discipline),
        summary: d.package || null,
        budget: formatUsd(d.budget),
        deadline: d.deadline ?? null,
        message: d.message,
        inboxUrl: `${await requestOrigin()}/studio/requests`,
      });
    }
  } catch {
    // ignore: notification is optional
  }

  revalidatePath("/", "layout");
  return { status: "success", values: {}, errors: {}, editorName };
}

export type RequestActionResult = { ok: true } | { ok: false; error: string };

const idSchema = z.guid();

export async function answerHireRequest(
  id: string,
  answer: "accepted" | "declined",
): Promise<RequestActionResult> {
  if (!idSchema.safeParse(id).success) {
    return { ok: false, error: "Unknown request." };
  }
  if (answer !== "accepted" && answer !== "declined") {
    return { ok: false, error: "Unknown answer." };
  }
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to answer requests." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hire_requests")
    .update({ status: answer })
    .eq("id", id)
    .eq("editor_id", viewer.user.id)
    .eq("status", "new")
    .select("id");
  if (error || !data?.length) {
    return {
      ok: false,
      error: "This request was already answered or withdrawn.",
    };
  }

  await logEvent("hire_request_answered", id);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function withdrawHireRequest(
  id: string,
): Promise<RequestActionResult> {
  if (!idSchema.safeParse(id).success) {
    return { ok: false, error: "Unknown request." };
  }
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to manage requests." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("hire_requests")
    .update({ status: "withdrawn" })
    .eq("id", id)
    .eq("hirer_id", viewer.user.id)
    .eq("status", "new")
    .select("id");
  if (error || !data?.length) {
    return {
      ok: false,
      error: "This request was already answered or withdrawn.",
    };
  }

  revalidatePath("/", "layout");
  return { ok: true };
}
