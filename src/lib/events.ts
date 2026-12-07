import "server-only";
import { createClient } from "@/lib/supabase/server";

export type EventType =
  | "profile_view"
  | "reel_play"
  | "save"
  | "unsave"
  | "hire_request"
  | "hire_request_answered"
  | "hire_request_replied"
  | "role_chosen"
  | "editor_profile_created"
  | "editor_profile_updated"
  | "reel_uploaded"
  | "reel_deleted";

/** Best-effort analytics. Only signed-in users can write events (RLS); failures are ignored. */
export async function logEvent(
  type: EventType,
  targetId?: string | null,
): Promise<void> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    await supabase
      .from("events")
      .insert({ user_id: user.id, type, target_id: targetId ?? null });
  } catch {
    // analytics must never break a request
  }
}
