import "server-only";
import { redirect } from "next/navigation";
import { isTalentRole } from "@/lib/agencies";
import { createClient } from "@/lib/supabase/server";

export type Viewer = Awaited<ReturnType<typeof getViewer>>;

/** The signed-in user with their profile rows, or null. Verified against the auth server. */
export async function getViewer() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: editor }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, name, avatar_url, role, country, city, timezone, company")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("editor_profiles")
      .select("handle")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  return { user, profile, editorHandle: editor?.handle ?? null };
}

/** Where a user should land after sign-in, based on how far through onboarding they are. */
export function nextPathFor(viewer: NonNullable<Viewer>): string {
  const role = viewer.profile?.role;
  if (!role) return "/onboarding/role";
  if (isTalentRole(role)) {
    if (viewer.editorHandle) return `/@${viewer.editorHandle}`;
    return role === "agency" ? "/onboarding/agency" : "/onboarding/editor";
  }
  return viewer.profile?.name ? "/explore" : "/onboarding/hirer";
}

/** Redirects to /login when signed out. */
export async function requireViewer(next?: string) {
  const viewer = await getViewer();
  if (!viewer) {
    redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }
  return viewer;
}
