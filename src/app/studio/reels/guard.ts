import "server-only";
import { redirect } from "next/navigation";
import { isTalentRole } from "@/lib/agencies";
import { requireViewer } from "@/lib/auth";

/** Signed-in creator or agency with a finished editor profile, or a redirect to the right onboarding step. */
export async function requireEditor(next: string) {
  const viewer = await requireViewer(next);
  const role = viewer.profile?.role;
  if (!role) redirect("/onboarding/role");
  if (!isTalentRole(role)) redirect("/onboarding/role");
  if (!viewer.editorHandle) {
    redirect(role === "agency" ? "/onboarding/agency" : "/onboarding/editor");
  }
  return { ...viewer, editorHandle: viewer.editorHandle };
}
