"use server";

import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import type { TalentKind } from "@/lib/agencies";
import { createClient } from "@/lib/supabase/server";

/**
 * The /hire chooser. Remembers the choice in a signed-in hirer's AI needs (when they have
 * some) so recommendations follow it, then opens Explore on that kind of talent.
 */
export async function chooseTalentKind(formData: FormData): Promise<never> {
  const kind: TalentKind =
    formData.get("kind") === "agency" ? "agency" : "creator";

  try {
    const viewer = await getViewer();
    if (viewer?.profile?.role === "hirer") {
      const supabase = await createClient();
      // No row yet means no needs: nothing to update (and that's fine).
      await supabase
        .from("hirer_needs")
        .update({ talent_kind: kind })
        .eq("hirer_id", viewer.user.id);
    }
  } catch {
    // best-effort: the choice still opens Explore
  }

  redirect(`/explore?kind=${kind}`);
}
