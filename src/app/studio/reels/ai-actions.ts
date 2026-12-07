"use server";

import { z } from "zod";
import { claudeAvailable } from "@/lib/ai/claude";
import {
  suggestReelTags,
  type ReelTagSuggestion,
} from "@/lib/ai/features/reel-tagging";
import { isDiscipline } from "@/lib/disciplines";
import { createClient } from "@/lib/supabase/server";
import { requireEditor } from "./guard";

/** Whether AI tagging runs (the form only grabs and sends frames when it does). */
export async function reelTaggingStatus(): Promise<{ ai: boolean }> {
  await requireEditor("/studio/reels/new");
  return { ai: claudeAvailable() };
}

// ~512px JPEG at 0.7 is 20–80 KB; base64 adds a third. Cap well under the action body limit.
const MAX_FRAME_BASE64 = 250_000;

const inputSchema = z.object({
  title: z.string().max(100).default(""),
  frames: z
    .array(
      z
        .string()
        .max(MAX_FRAME_BASE64)
        .regex(/^[A-Za-z0-9+/]+=*$/),
    )
    .max(3)
    .default([]),
  width: z.number().int().positive().max(10000).nullable(),
  height: z.number().int().positive().max(10000).nullable(),
  durationS: z.number().positive().max(36000).nullable(),
});

export type ReelTagSuggestionResult =
  | { ok: true; suggestion: ReelTagSuggestion; source: "claude" | "rules" }
  | { ok: false };

/** Suggests discipline/niche/style/format for a reel being uploaded. Frames are not stored. */
export async function suggestReelTagsAction(
  input: z.input<typeof inputSchema>,
): Promise<ReelTagSuggestionResult> {
  const viewer = await requireEditor("/studio/reels/new");
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const supabase = await createClient();
  const { data: ep } = await supabase
    .from("editor_profiles")
    .select("primary_discipline, secondary_disciplines")
    .eq("user_id", viewer.user.id)
    .maybeSingle();
  const creatorDisciplines = [
    ep?.primary_discipline,
    ...(ep?.secondary_disciplines ?? []),
  ].filter(isDiscipline);

  const { title, frames, width, height, durationS } = parsed.data;
  const result = await suggestReelTags({
    supabase,
    userId: viewer.user.id,
    title,
    frames: claudeAvailable()
      ? frames.map((base64) => ({ mediaType: "image/jpeg" as const, base64 }))
      : [],
    creatorDisciplines,
    shape: { width, height, durationS },
  });
  return { ok: true, ...result };
}
