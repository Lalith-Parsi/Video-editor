"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireViewer } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export async function chooseRole(formData: FormData) {
  const role = formData.get("role");
  if (role !== "editor" && role !== "hirer" && role !== "agency") {
    redirect("/onboarding/role");
  }

  const viewer = await requireViewer("/onboarding/role");
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ role })
    .eq("id", viewer.user.id);
  if (error) redirect("/onboarding/role?error=save_failed");

  await supabase
    .from("events")
    .insert({ user_id: viewer.user.id, type: "role_chosen", target_id: role });
  revalidatePath("/", "layout");
  redirect(
    role === "editor"
      ? "/onboarding/editor"
      : role === "agency"
        ? "/onboarding/agency"
        : "/onboarding/hirer",
  );
}
