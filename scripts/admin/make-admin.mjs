// Grants the admin role to one account on the LOCAL Supabase.
//   npm run admin:grant -- you@example.com            (refuses if the account already has another role)
//   npm run admin:grant -- you@example.com --force    (overrides an existing editor/hirer/agency role)
// The service role key comes from `supabase status -o env` and is never printed.

import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

function usage(msg) {
  if (msg) console.error(msg);
  console.error("Usage: npm run admin:grant -- <email> [--force]");
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes("--force");
const unknownFlags = args.filter((a) => a.startsWith("-") && a !== "--force");
if (unknownFlags.length) usage(`Unknown option: ${unknownFlags.join(" ")}`);
const emails = args.filter((a) => !a.startsWith("-"));
if (emails.length !== 1) usage();
const email = emails[0].trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
  usage(`Not an email address: ${email}`);

function localSupabaseEnv() {
  if (process.env.HOSTED_SUPABASE_URL) {
    if (process.env.ALLOW_HOSTED_DEMO !== "yes" || !process.env.HOSTED_SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("Hosted target needs ALLOW_HOSTED_DEMO=yes and HOSTED_SUPABASE_SERVICE_ROLE_KEY.");
    }
    return {
      API_URL: process.env.HOSTED_SUPABASE_URL,
      SERVICE_ROLE_KEY: process.env.HOSTED_SUPABASE_SERVICE_ROLE_KEY,
    };
  }
  let out;
  try {
    out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, PATH: `/usr/local/bin:${process.env.PATH}` },
    });
  } catch {
    throw new Error(
      "Couldn't read `supabase status`. Is local Supabase running? Try `npm run db:start`.",
    );
  }
  const env = {};
  for (const line of out.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  if (!env.API_URL || !env.SERVICE_ROLE_KEY) {
    throw new Error(
      "`supabase status` did not report API_URL and SERVICE_ROLE_KEY.",
    );
  }
  const host = new URL(env.API_URL).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(
      `Refusing to run: API_URL host is "${host}", not 127.0.0.1/localhost. admin:grant is local-only.`,
    );
  }
  return env;
}

async function findUserId(supabase) {
  // profiles.email mirrors auth email; fall back to scanning auth users
  const { data: profile } = await supabase
    .from("profiles")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  if (profile) return profile.id;
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 1000,
    });
    if (error) throw error;
    const user = data.users.find((u) => u.email?.toLowerCase() === email);
    if (user) return user.id;
    if (data.users.length < 1000) return null;
  }
}

async function main() {
  const env = localSupabaseEnv();
  const supabase = createClient(env.API_URL, env.SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const userId = await findUserId(supabase);
  if (!userId) {
    console.error(`No account with email ${email}. Sign up in the app first.`);
    process.exit(1);
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!profile) {
    console.error(
      `${email} has no profile row yet. Sign in once so it's created, then retry.`,
    );
    process.exit(1);
  }
  if (profile.role === "admin") {
    console.log(`${email} is already an admin.`);
    return;
  }
  if (profile.role && !force) {
    console.error(
      `${email} already has the role "${profile.role}". Re-run with --force to replace it with "admin".`,
    );
    process.exit(1);
  }

  const { error: updateError } = await supabase
    .from("profiles")
    .update({ role: "admin" })
    .eq("id", userId);
  if (updateError) throw updateError;
  console.log(
    `${email} is now an admin${profile.role ? ` (was "${profile.role}")` : ""}. Open /admin/flags.`,
  );
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
