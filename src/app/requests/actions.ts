"use server";

import { revalidatePath } from "next/cache";
import { recordFlag, screenText } from "@/lib/ai/features/moderation";
import { z } from "zod";
import { AGENCY_SERVICE_SLUGS, serviceLabel } from "@/lib/agencies";
import { embedHireRequest } from "@/lib/ai/match";
import { getViewer } from "@/lib/auth";
import { DISCIPLINE_SLUGS, disciplineLabel } from "@/lib/disciplines";
import { logEvent } from "@/lib/events";
import { formatUsd } from "@/lib/format";
import { notifyEditorOfHireRequest } from "@/lib/notify";
import { formatBudgetRange } from "./request-ui";
import { requestOrigin } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

const emptyToUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const usd = (label: string) =>
  z
    .preprocess(
      emptyToUndefined,
      z.coerce
        .number({ error: `Enter a ${label} in US dollars.` })
        .min(1, `Enter a ${label} of at least $1.`)
        .max(10_000_000, `That ${label} looks too high.`)
        .optional(),
    )
    .transform((d) => (d == null ? null : Math.round(d * 100)));

const messageField = z
  .string({ error: "Tell them about your project." })
  .trim()
  .min(1, "Tell them about your project.")
  .max(4000, "Keep the brief under 4,000 characters.");

const footageField = z.preprocess(
  emptyToUndefined,
  z
    .url({
      protocol: /^https?$/,
      error: "Enter a full link starting with https://",
    })
    .max(2000, "That link is too long.")
    .optional(),
);

/** Agency projects: scope, services, a budget range and a rough timeline. */
const agencyRequestSchema = z
  .object({
    editorId: z.guid("Unknown agency."),
    projectScope: z
      .string({ error: "Describe the project scope." })
      .trim()
      .min(1, "Describe the project scope.")
      .max(4000, "Keep the scope under 4,000 characters."),
    services: z
      .array(z.enum(AGENCY_SERVICE_SLUGS, { error: "Unknown service." }))
      .max(AGENCY_SERVICE_SLUGS.length)
      .default([]),
    budget: usd("minimum budget"),
    budgetMax: usd("maximum budget"),
    timeline: z
      .string()
      .trim()
      .max(120, "Keep the timeline under 120 characters.")
      .optional()
      .default(""),
    message: messageField,
    footageUrl: footageField,
  })
  .refine(
    (d) => d.budget == null || d.budgetMax == null || d.budget <= d.budgetMax,
    {
      path: ["budgetMax"],
      message: "The maximum should be at least the minimum.",
    },
  );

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

export type HireFields =
  | keyof z.input<typeof hireRequestSchema>
  | keyof z.input<typeof agencyRequestSchema>;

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

  const isAgency = values.kind === "agency";
  const services = formData
    .getAll("services")
    .filter((v): v is string => typeof v === "string");
  if (isAgency) values.services = services.join(",");

  const parsed = isAgency
    ? agencyRequestSchema.safeParse({ ...values, services })
    : hireRequestSchema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors = z.flattenError(parsed.error as z.ZodError)
      .fieldErrors as Record<string, string[] | undefined>;
    const errors: HireFormState["errors"] = {};
    for (const [field, messages] of Object.entries(fieldErrors)) {
      if (messages?.[0]) errors[field as HireFields] = messages[0];
    }
    return { status: "error", values, errors };
  }
  const editorId = parsed.data.editorId;

  if (editorId === viewer.user.id) {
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
      "user_id, handle, kind, primary_discipline, profiles!editor_profiles_user_id_fkey(name)",
    )
    .eq("user_id", editorId)
    .maybeSingle();
  if (!editor) {
    return {
      status: "error",
      values,
      errors: {
        form: `That ${isAgency ? "agency" : "creator"} isn't available any more.`,
      },
    };
  }
  if ((editor.kind === "agency") !== isAgency) {
    return {
      status: "error",
      values,
      errors: { form: "This profile changed. Reload the page and try again." },
    };
  }
  const editorName = editor.profiles?.name ?? `@${editor.handle}`;

  // One shape for both kinds; agency-only columns stay empty for creators.
  const req = isAgency
    ? (() => {
        const d = parsed.data as z.output<typeof agencyRequestSchema>;
        return {
          discipline: editor.primary_discipline,
          package: null,
          budgetMin: d.budget,
          budgetMax: d.budgetMax,
          deadline: null,
          message: d.message,
          footageUrl: d.footageUrl ?? null,
          projectScope: d.projectScope,
          services: d.services,
          timeline: d.timeline || null,
        };
      })()
    : (() => {
        const d = parsed.data as z.output<typeof hireRequestSchema>;
        return {
          discipline: d.discipline ?? editor.primary_discipline,
          package: d.package || null,
          budgetMin: d.budget,
          budgetMax: null,
          deadline: d.deadline ?? null,
          message: d.message,
          footageUrl: d.footageUrl ?? null,
          projectScope: null,
          services: [] as string[],
          timeline: null,
        };
      })();

  // Trust & safety: screen the brief before it reaches the recipient. Clear scams,
  // spam and off-platform payment asks are held for admin review (never deleted).
  const screened = await screenText({
    supabase,
    userId: viewer.user.id,
    subjectType: "hire_request",
    text: [req.projectScope ?? req.package, req.message, req.footageUrl]
      .filter(Boolean)
      .join("\n"),
  });

  const { data: inserted, error } = await supabase
    .from("hire_requests")
    .insert({
      held_for_review: screened.hold,
      hirer_id: viewer.user.id,
      editor_id: editorId,
      discipline: req.discipline,
      package: req.package,
      budget_cents: req.budgetMin,
      budget_max_cents: req.budgetMax,
      deadline: req.deadline,
      message: req.message,
      footage_url: req.footageUrl,
      project_scope: req.projectScope,
      services_needed: req.services,
      timeline: req.timeline,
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

  await recordFlag({
    supabase,
    subjectType: "hire_request",
    subjectId: inserted.id,
    subjectUserId: viewer.user.id,
    category: screened.category,
    confidence: screened.confidence,
    source: screened.source,
    details: screened.details,
  });

  // Embed the brief for AI matching (never throws).
  await embedHireRequest(
    supabase,
    inserted.id,
    [
      req.projectScope ?? req.package,
      req.message,
      req.services.length
        ? `Services: ${req.services.map(serviceLabel).join(", ")}`
        : null,
    ]
      .filter(Boolean)
      .join("\n"),
  );

  await logEvent("hire_request", inserted.id);

  // Email the editor. Best-effort: the in-app inbox works even if this fails.
  // Held requests are delivered (and emailed) only after an admin releases them.
  if (!screened.hold)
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
          discipline: isAgency ? null : disciplineLabel(req.discipline),
          summary: req.package,
          budget: isAgency
            ? formatBudgetRange(req.budgetMin, req.budgetMax)
            : formatUsd(req.budgetMin),
          deadline: req.deadline,
          message: req.message,
          agency: isAgency
            ? {
                projectScope: req.projectScope,
                services: req.services.map(serviceLabel),
                timeline: req.timeline,
              }
            : null,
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

const replySchema = z.object({
  id: z.guid("Unknown request."),
  reply: z
    .string({ error: "Write a reply first." })
    .trim()
    .min(1, "Write a reply first.")
    .max(4000, "Keep the reply under 4,000 characters."),
  decision: z.enum(["accepted", "declined"]).optional(),
});

/**
 * The recipient replies to a request, optionally accepting or declining it in the same update.
 * Replying again replaces the earlier reply.
 */
export async function replyToHireRequest(
  id: string,
  reply: string,
  decision?: "accepted" | "declined",
): Promise<RequestActionResult> {
  const parsed = replySchema.safeParse({ id, reply, decision });
  if (!parsed.success) {
    const errors = z.flattenError(parsed.error).fieldErrors;
    return {
      ok: false,
      error:
        errors.reply?.[0] ??
        errors.id?.[0] ??
        errors.decision?.[0] ??
        "Invalid reply.",
    };
  }
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to reply." };

  const supabase = await createClient();
  let query = supabase
    .from("hire_requests")
    .update({
      reply: parsed.data.reply,
      replied_at: new Date().toISOString(),
      ...(parsed.data.decision ? { status: parsed.data.decision } : {}),
    })
    .eq("id", parsed.data.id)
    .eq("editor_id", viewer.user.id)
    .neq("status", "withdrawn");
  if (parsed.data.decision) query = query.eq("status", "new");
  const { data, error } = await query.select("id");
  if (error || !data?.length) {
    return {
      ok: false,
      error: parsed.data.decision
        ? "This request was already answered or withdrawn."
        : "We couldn't send your reply. The request may have been withdrawn.",
    };
  }

  await logEvent(
    parsed.data.decision ? "hire_request_answered" : "hire_request_replied",
    parsed.data.id,
  );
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
