function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Missing ${name}. Copy .env.example to .env.local and fill it in (see README).`,
    );
  }
  return value;
}

// Read with literal property access so Next.js can inline NEXT_PUBLIC_* values.
export const supabaseUrl = () =>
  required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);

export const supabaseAnonKey = () =>
  required(
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );

/** Google sign-in stays hidden until real OAuth credentials are configured. */
export const googleAuthEnabled = () =>
  process.env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED === "true";
