import "server-only";
import { notFound } from "next/navigation";
import { getViewer } from "@/lib/auth";

/** True when the signed-in user has profiles.role = 'admin' (set by SQL / `npm run admin:grant` only). */
export async function isAdmin(): Promise<boolean> {
  const viewer = await getViewer();
  return viewer?.profile?.role === "admin";
}

/** The admin viewer, or a 404 for everyone else (the admin area isn't advertised). */
export async function requireAdmin() {
  const viewer = await getViewer();
  if (!viewer || viewer.profile?.role !== "admin") notFound();
  return viewer;
}
