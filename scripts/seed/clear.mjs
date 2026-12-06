#!/usr/bin/env node
// Removes all demo data from the LOCAL Supabase: every user whose profile has is_demo = true
// (their profiles, editor profiles, reels, pairs, saves and requests cascade) plus their files
// in the "avatars" and "reels" buckets. Usage: npm run db:seed:clear

import { adminClient, clearDemo } from "./lib.mjs";

try {
  const { supabase, apiUrl } = adminClient();
  console.log(`Clearing demo data from ${apiUrl} …`);
  await clearDemo(supabase);
} catch (err) {
  console.error(`✗ ${err.message ?? err}`);
  process.exit(1);
}
