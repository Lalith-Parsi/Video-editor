"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type FeedbackResult = { ok: true } | { ok: false; error: string };

const schema = z.object({
  kind: z.enum(["bug", "idea", "love", "other"]),
  message: z.string().trim().min(3, "Tell us a little more.").max(4000),
  email: z
    .union([z.literal(""), z.email("That email doesn't look right.")])
    .optional(),
  page: z.string().max(500).optional(),
});

export async function sendFeedback(input: unknown): Promise<FeedbackResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Check the form.",
    };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const ua = (await headers()).get("user-agent")?.slice(0, 500) ?? null;

  // No .select(): testers can insert but not read feedback back.
  const { error } = await supabase.from("feedback").insert({
    user_id: user?.id ?? null,
    email: parsed.data.email || user?.email || null,
    kind: parsed.data.kind,
    message: parsed.data.message,
    page: parsed.data.page || null,
    user_agent: ua,
  });
  if (error) return { ok: false, error: "Couldn't send. Try again." };
  return { ok: true };
}
