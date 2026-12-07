import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { CoachInput } from "@/lib/ai/features/profile-coach-rules";
import type { Database } from "@/lib/supabase/database.types";

/** Loads what the profile coach looks at: the talent profile and its live reels. */
export async function loadCoachInput(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<CoachInput | null> {
  const [{ data: ep }, { data: reels }] = await Promise.all([
    supabase
      .from("editor_profiles")
      .select(
        "kind, headline, bio, niches, styles, tools, languages, services, primary_discipline, secondary_disciplines",
      )
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("reels")
      .select("title, niche, style, discipline")
      .eq("editor_id", userId)
      .neq("status", "removed")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);
  if (!ep) return null;
  return {
    kind: ep.kind === "agency" ? "agency" : "creator",
    headline: ep.headline,
    bio: ep.bio,
    niches: ep.niches,
    styles: ep.styles,
    tools: ep.tools,
    languages: ep.languages,
    services: ep.services,
    primaryDiscipline: ep.primary_discipline,
    secondaryDisciplines: ep.secondary_disciplines,
    reels: reels ?? [],
  };
}
