"use server";

import { z } from "zod";
import { serviceLabel } from "@/lib/agencies";
import { claudeAvailable } from "@/lib/ai/claude";
import { writeBrief, type Brief } from "@/lib/ai/features/brief-writer";
import {
  draftReply,
  type ReplyDraft,
  type ReplyIntent,
} from "@/lib/ai/features/reply-draft";
import { getViewer } from "@/lib/auth";
import { disciplineLabel, isDiscipline } from "@/lib/disciplines";
import { createClient } from "@/lib/supabase/server";

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: string };

const REASONS: Record<string, string> = {
  unavailable: "AI help isn't available right now.",
  rate_limited: "You've used AI help a lot this hour. Try again later.",
  refusal: "AI help couldn't write this one. Try rewording it.",
  max_tokens: "That was too long for AI help. Try a shorter version.",
  invalid_output: "AI help returned something unexpected. Try again.",
  error: "AI help failed. Try again in a moment.",
};

/** Lets client components (e.g. the hire sheet) ask whether to show AI buttons. */
export async function aiAvailable(): Promise<boolean> {
  return claudeAvailable();
}

const briefInput = z.object({
  editorId: z.guid(),
  roughIdea: z
    .string()
    .trim()
    .min(10, "Write a sentence or two about the project first.")
    .max(4000, "Keep it under 4,000 characters."),
  discipline: z.string().nullable().optional(),
  today: z.iso.date().optional(),
});

/** Hire sheet: "Help me write this". Returns a structured brief; nothing is sent. */
export async function writeHireBrief(input: {
  editorId: string;
  roughIdea: string;
  discipline?: string | null;
  today?: string;
}): Promise<AiResult<Brief>> {
  const parsed = briefInput.safeParse(input);
  if (!parsed.success) {
    const first = z.flattenError(parsed.error).fieldErrors.roughIdea?.[0];
    return { ok: false, error: first ?? "Something's off with that request." };
  }
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to use AI help." };
  if (!claudeAvailable()) return { ok: false, error: REASONS.unavailable };

  const supabase = await createClient();
  const { data: editor } = await supabase
    .from("editor_profiles")
    .select(
      "kind, primary_discipline, rate_min_cents, budget_min_cents, budget_max_cents, services, handle, profiles!editor_profiles_user_id_fkey(name, timezone)",
    )
    .eq("user_id", parsed.data.editorId)
    .maybeSingle();
  if (!editor) return { ok: false, error: "That profile isn't available." };

  const isAgency = editor.kind === "agency";
  const discipline = isDiscipline(parsed.data.discipline)
    ? parsed.data.discipline
    : editor.primary_discipline;

  const result = await writeBrief(supabase, viewer.user.id, {
    roughIdea: parsed.data.roughIdea,
    kind: isAgency ? "agency" : "creator",
    discipline: isAgency ? null : disciplineLabel(discipline),
    creatorName: editor.profiles?.name ?? `@${editor.handle}`,
    rateMinCents: isAgency
      ? (editor.budget_min_cents ?? editor.rate_min_cents)
      : editor.rate_min_cents,
    rateMaxCents: isAgency ? editor.budget_max_cents : null,
    creatorTimezone: editor.profiles?.timezone ?? null,
    services: isAgency ? editor.services.map(serviceLabel) : [],
    today: parsed.data.today ?? new Date().toISOString().slice(0, 10),
  });
  if (!result.ok)
    return { ok: false, error: REASONS[result.reason] ?? REASONS.error };
  return result;
}

const draftInput = z.object({
  requestId: z.guid(),
  intent: z.enum(["accept", "decline", "clarify", "proposal"]),
});

/** Inbox: drafts a reply for the recipient to edit. Nothing is sent. */
export async function draftHireReply(
  requestId: string,
  intent: ReplyIntent,
): Promise<AiResult<ReplyDraft>> {
  const parsed = draftInput.safeParse({ requestId, intent });
  if (!parsed.success) return { ok: false, error: "Unknown request." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to use AI help." };
  if (!claudeAvailable()) return { ok: false, error: REASONS.unavailable };

  const supabase = await createClient();
  const [{ data: r }, { data: me }] = await Promise.all([
    supabase
      .from("hire_requests")
      .select(
        "discipline, package, message, budget_cents, budget_max_cents, deadline, timeline, footage_url, target_kind, project_scope, services_needed, hirer:profiles!hire_requests_hirer_id_fkey(name)",
      )
      .eq("id", parsed.data.requestId)
      .eq("editor_id", viewer.user.id)
      .maybeSingle(),
    supabase
      .from("editor_profiles")
      .select(
        "kind, headline, rate_min_cents, budget_min_cents, budget_max_cents, turnaround_days, services, handle",
      )
      .eq("user_id", viewer.user.id)
      .maybeSingle(),
  ]);
  if (!r || !me) return { ok: false, error: "Unknown request." };

  const isAgency = r.target_kind === "agency";
  const result = await draftReply(supabase, viewer.user.id, {
    intent: parsed.data.intent,
    request: {
      hirerName: r.hirer?.name ?? null,
      kind: isAgency ? "agency" : "creator",
      discipline: isAgency ? null : disciplineLabel(r.discipline),
      title: (isAgency ? r.project_scope : r.package) ?? null,
      message: r.message,
      services: r.services_needed.map(serviceLabel),
      budgetMinCents: r.budget_cents,
      budgetMaxCents: r.budget_max_cents,
      deadline: r.deadline,
      timeline: r.timeline,
      hasFootage: !!r.footage_url,
    },
    creatorProfile: {
      name: viewer.profile?.name ?? `@${me.handle}`,
      kind: me.kind === "agency" ? "agency" : "creator",
      headline: me.headline,
      rateMinCents: me.rate_min_cents,
      budgetMinCents: me.budget_min_cents,
      budgetMaxCents: me.budget_max_cents,
      turnaroundDays: me.turnaround_days,
      services: me.services.map(serviceLabel),
    },
  });
  if (!result.ok)
    return { ok: false, error: REASONS[result.reason] ?? REASONS.error };
  return result;
}
