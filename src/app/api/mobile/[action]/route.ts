import { saveAgencyProfile } from "@/app/onboarding/agency/actions";
import { saveEditorProfile } from "@/app/onboarding/editor/actions";
import { saveHirerProfile } from "@/app/onboarding/hirer/actions";
import { sendHireRequest } from "@/app/requests/actions";
import { createReel } from "@/app/studio/reels/actions";
import type { CreateReelInput } from "@/app/studio/reels/schema";
import { bearerToken } from "@/lib/supabase/server";

/**
 * JSON endpoints for the Ritmo.ai mobile app. The app signs in with Supabase and sends its
 * access token as `Authorization: Bearer <jwt>`; each endpoint runs the same server action
 * the website uses (validation, trust & safety, AI matching data, emails), as that user.
 *
 * Form-style actions take a JSON object of fields (arrays become repeated form fields) and
 * answer `{ ok, errors?, redirect?, ... }`. A redirect from an action means it succeeded and
 * says where the website would go next.
 */

type Fields = Record<string, string | string[] | number | boolean | null | undefined>;

const toFormData = (fields: Fields) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value == null) continue;
    if (Array.isArray(value)) for (const v of value) fd.append(key, String(v));
    else fd.append(key, String(value));
  }
  return fd;
};

/** Next.js redirect() throws an error whose digest is "NEXT_REDIRECT;<type>;<url>;<status>;". */
const redirectTarget = (error: unknown): string | null => {
  const digest = (error as { digest?: unknown } | null)?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT;")) return null;
  return digest.split(";")[2] ?? null;
};

const SIGN_IN_PATH = /^\/login\b/;
const WRONG_STEP = new Set([
  "/onboarding/role",
  "/onboarding/editor",
  "/onboarding/agency",
  "/onboarding/hirer",
]);

type Handler = (body: Fields) => Promise<Record<string, unknown>>;

const formState = { values: {}, errors: {} };

const handlers: Record<string, Handler> = {
  "hire-request": async (body) => {
    const res = await sendHireRequest({ status: "idle", ...formState }, toFormData(body));
    return { ok: res.status === "success", errors: res.errors, editorName: res.editorName };
  },
  "editor-profile": async (body) => {
    const res = await saveEditorProfile(formState, toFormData(body));
    return { ok: false, errors: res.errors };
  },
  "agency-profile": async (body) => {
    const res = await saveAgencyProfile(formState, toFormData(body));
    return { ok: false, errors: res.errors };
  },
  "hirer-profile": async (body) => {
    const res = await saveHirerProfile(formState, toFormData(body));
    return { ok: false, errors: res.errors };
  },
  reel: async (body) => {
    const res = await createReel(body as unknown as CreateReelInput);
    return res.ok ? { ok: true, id: res.id } : { ok: false, errors: res.errors };
  },
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  const { action } = await params;
  const handler = handlers[action];
  if (!handler) return Response.json({ error: "Unknown action" }, { status: 404 });

  if (!(await bearerToken())) {
    return Response.json({ error: "Sign in first." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Expected a JSON object" }, { status: 400 });
  }

  try {
    return Response.json(await handler(body as Fields));
  } catch (error) {
    const to = redirectTarget(error);
    if (to && SIGN_IN_PATH.test(to)) {
      return Response.json({ error: "Your sign-in expired. Sign in again." }, { status: 401 });
    }
    // Sent back to an earlier onboarding step: the account isn't ready for this (no role, wrong
    // role, no profile yet). Other redirects are where the website goes after a success.
    if (to && WRONG_STEP.has(to)) {
      return Response.json({ ok: false, redirect: to, errors: { form: "Finish setting up your account first." } });
    }
    if (to) return Response.json({ ok: true, redirect: to });
    console.error("mobile api", action, error);
    return Response.json({ error: "Something went wrong. Try again." }, { status: 500 });
  }
}
