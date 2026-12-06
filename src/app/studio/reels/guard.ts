import "server-only";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";

/** Signed-in editor with a finished editor profile, or a redirect to the right onboarding step. */
export async function requireEditor(next: string) {
  const viewer = await requireViewer(next);
  const role = viewer.profile?.role;
  if (!role) redirect("/onboarding/role");
  if (role !== "editor") redirect("/onboarding/role");
  if (!viewer.editorHandle) redirect("/onboarding/editor");
  return { ...viewer, editorHandle: viewer.editorHandle };
}
