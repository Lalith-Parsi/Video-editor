import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { getViewer, nextPathFor } from "@/lib/auth";
import { requestOrigin, safeNextPath } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";

/** Finishes magic-link and OAuth sign-in, then sends the user to the right onboarding step. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Use the Host the visitor used (not nextUrl.origin, which dev reports as localhost)
  // so the session cookie and the redirect target share a host.
  const origin = await requestOrigin();
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  const supabase = await createClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type }))
      .error;
  }

  if (!ok) {
    return NextResponse.redirect(new URL("/login?error=link_invalid", origin));
  }

  const viewer = await getViewer();
  const destination = viewer
    ? viewer.profile?.role
      ? (next ?? nextPathFor(viewer))
      : nextPathFor(viewer)
    : "/";
  return NextResponse.redirect(new URL(destination, origin));
}
