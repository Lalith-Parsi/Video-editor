import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";
import type { Database } from "./database.types";

/**
 * The Supabase access token from an `Authorization: Bearer <jwt>` header, as the mobile app
 * sends it. Null for browser requests, which use the session cookies instead.
 */
export async function bearerToken(): Promise<string | null> {
  const value = (await headers()).get("authorization");
  const match = value?.match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

/**
 * The signed-in user, verified against the auth server. Works for both cookie sessions
 * (web) and bearer tokens (mobile app).
 */
export async function getAuthUser(
  supabase: Awaited<ReturnType<typeof createClient>>,
) {
  const token = await bearerToken();
  const {
    data: { user },
  } = token
    ? await supabase.auth.getUser(token)
    : await supabase.auth.getUser();
  return user;
}

/** Supabase client for Server Components, Server Actions and Route Handlers. Create one per request. */
export async function createClient() {
  // Auth reads the clock and cookies, so everything using this client is request-time.
  await connection();

  // Mobile app: act as the token's user (row-level security applies), no cookies.
  const token = await bearerToken();
  if (token) {
    return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
      cookies: { getAll: () => [], setAll: () => {} },
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
  }

  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // The proxy refreshes the session, so this is safe to ignore.
        }
      },
    },
  });
}
