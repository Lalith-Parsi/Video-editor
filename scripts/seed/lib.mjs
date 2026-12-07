// Shared helpers for the demo seed scripts: local-only Supabase admin client + demo cleanup.

import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { DEMO_EMAIL_DOMAIN } from "./demo-data.mjs";

/** Reads API_URL and SERVICE_ROLE_KEY from `supabase status -o env`. Never prints the key. */
function localSupabaseEnv() {
  let out;
  try {
    out = execFileSync("npx", ["supabase", "status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, PATH: `/usr/local/bin:${process.env.PATH}` },
    });
  } catch {
    throw new Error("Couldn't read `supabase status`. Is local Supabase running? Try `npm run db:start`.");
  }
  const env = {};
  for (const line of out.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  if (!env.API_URL || !env.SERVICE_ROLE_KEY) {
    throw new Error("`supabase status` did not report API_URL and SERVICE_ROLE_KEY.");
  }
  return env;
}

/**
 * Hosted Supabase target, opted into explicitly: HOSTED_SUPABASE_URL, HOSTED_SUPABASE_SERVICE_ROLE_KEY
 * and ALLOW_HOSTED_DEMO=yes (put them in the git-ignored .env.hosted; see `npm run hosted:seed`).
 */
export function hostedSupabaseEnv() {
  const url = process.env.HOSTED_SUPABASE_URL;
  if (!url) return null;
  if (process.env.ALLOW_HOSTED_DEMO !== "yes") {
    throw new Error("HOSTED_SUPABASE_URL is set but ALLOW_HOSTED_DEMO is not \"yes\". Refusing to touch a hosted database.");
  }
  const key = process.env.HOSTED_SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("HOSTED_SUPABASE_SERVICE_ROLE_KEY is missing.");
  if (new URL(url).protocol !== "https:") throw new Error("HOSTED_SUPABASE_URL must be https.");
  return { API_URL: url, SERVICE_ROLE_KEY: key };
}

/** Service-role client for the LOCAL Supabase, or the hosted one when explicitly opted in. */
export function adminClient() {
  const hosted = hostedSupabaseEnv();
  if (hosted) {
    const supabase = createClient(hosted.API_URL, hosted.SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    return { supabase, apiUrl: hosted.API_URL };
  }
  const env = localSupabaseEnv();
  const host = new URL(env.API_URL).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Refusing to run: API_URL host is "${host}", not 127.0.0.1/localhost. Demo seeding is local-only.`);
  }
  const supabase = createClient(env.API_URL, env.SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return { supabase, apiUrl: env.API_URL };
}

async function listFolder(supabase, bucket, prefix) {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const item of data) {
      const path = `${prefix}/${item.name}`;
      // folders come back with id === null
      if (item.id === null) files.push(...(await listFolder(supabase, bucket, path)));
      else files.push(path);
    }
    if (data.length < 1000) break;
  }
  return files;
}

/** Ids of every demo account: profiles.is_demo, plus any leftover @demo.ritmo.local auth users. */
async function demoUserIds(supabase) {
  const ids = new Set();
  const { data, error } = await supabase.from("profiles").select("id").eq("is_demo", true);
  if (error) throw error;
  for (const r of data) ids.add(r.id);
  for (let page = 1; ; page++) {
    const { data: res, error: e } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (e) throw e;
    for (const u of res.users) if (u.email?.endsWith(`@${DEMO_EMAIL_DOMAIN}`)) ids.add(u.id);
    if (res.users.length < 1000) break;
  }
  return [...ids];
}

/** Deletes every demo user (rows cascade) and their files in the avatars and reels buckets. */
export async function clearDemo(supabase, log = console.log) {
  const ids = await demoUserIds(supabase);
  let files = 0;
  for (const id of ids) {
    for (const bucket of ["avatars", "reels"]) {
      const paths = await listFolder(supabase, bucket, id);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await supabase.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw error;
      }
      files += paths.length;
    }
    const { error } = await supabase.auth.admin.deleteUser(id);
    if (error) throw error;
  }
  log(`Removed ${ids.length} demo users and ${files} storage objects.`);
  return { users: ids.length, files };
}
