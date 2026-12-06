"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { createClient } from "@/lib/supabase/server";

export type SaveResult = { ok: true } | { ok: false; error: string };

const editorIdSchema = z.guid();

export async function saveEditor(editorId: string): Promise<SaveResult> {
  const parsed = editorIdSchema.safeParse(editorId);
  if (!parsed.success) return { ok: false, error: "Unknown creator." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to save creators." };
  if (viewer.user.id === parsed.data) {
    return { ok: false, error: "You can't save yourself." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("saves")
    .upsert(
      { user_id: viewer.user.id, editor_id: parsed.data },
      { onConflict: "user_id,editor_id", ignoreDuplicates: true },
    );
  if (error) return { ok: false, error: "Couldn't save. Try again." };

  await logEvent("save", parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function unsaveEditor(editorId: string): Promise<SaveResult> {
  const parsed = editorIdSchema.safeParse(editorId);
  if (!parsed.success) return { ok: false, error: "Unknown creator." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, error: "Sign in to manage saved creators." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("saves")
    .delete()
    .eq("user_id", viewer.user.id)
    .eq("editor_id", parsed.data);
  if (error) return { ok: false, error: "Couldn't remove. Try again." };

  await logEvent("unsave", parsed.data);
  revalidatePath("/", "layout");
  return { ok: true };
}
