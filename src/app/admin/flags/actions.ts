"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FlagActionResult = { ok: true } | { ok: false; error: string };

const flagId = z.coerce.number().int().positive();
const decision = z.enum(["dismiss", "action", "release", "keep_held"]);

/**
 * One admin decision on a flag:
 * - dismiss: not a problem
 * - action: confirmed, handled
 * - release: held hire request becomes visible to the recipient; flag dismissed
 * - keep_held: request stays hidden; flag actioned
 * Row-level security (is_admin()) enforces the same check in the database.
 */
export async function reviewFlag(
  rawFlagId: unknown,
  rawDecision: unknown,
): Promise<FlagActionResult> {
  const id = flagId.safeParse(rawFlagId);
  const what = decision.safeParse(rawDecision);
  if (!id.success || !what.success)
    return { ok: false, error: "Unknown flag." };

  const viewer = await getViewer();
  if (!viewer || viewer.profile?.role !== "admin")
    return { ok: false, error: "Admins only." };
  const supabase = await createClient();

  const { data: flag, error: readError } = await supabase
    .from("ai_flags")
    .select("id, subject_type, subject_id, status")
    .eq("id", id.data)
    .maybeSingle();
  if (readError || !flag)
    return { ok: false, error: "That flag no longer exists." };

  if (what.data === "release" || what.data === "keep_held") {
    if (flag.subject_type !== "hire_request")
      return { ok: false, error: "Only hire requests can be held." };
    if (what.data === "release") {
      const { error } = await supabase
        .from("hire_requests")
        .update({ held_for_review: false })
        .eq("id", flag.subject_id);
      if (error) {
        console.warn(`[admin] release failed: ${error.message}`);
        return {
          ok: false,
          error: `Couldn't release the request: ${error.message}`,
        };
      }
    }
  }

  const status =
    what.data === "dismiss" || what.data === "release"
      ? "dismissed"
      : "actioned";
  const { error } = await supabase
    .from("ai_flags")
    .update({
      status,
      reviewed_by: viewer.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", flag.id);
  if (error)
    return { ok: false, error: "Couldn't update the flag. Try again." };

  revalidatePath("/admin/flags");
  if (what.data === "release") revalidatePath("/studio/requests");
  return { ok: true };
}
