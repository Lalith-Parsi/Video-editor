#!/usr/bin/env node
// Seeds fictional demo creators, reels, before/after pairs and hirers into the LOCAL Supabase.
// Idempotent: existing demo accounts are cleared first, then everything is recreated.
// Media is generated locally with ffmpeg (cached in scripts/seed/.cache/).
// Finishes by running the AI embedding backfill (scripts/ai/backfill.mjs) so matching works.
// Usage: npm run db:seed   (remove with npm run db:seed:clear; skip the backfill with --no-backfill)

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGENCIES, CREATORS, DEMO_EMAIL_DOMAIN, HIRERS } from "./demo-data.mjs";
import { DIRS, generateAll, mediaTotalBytes } from "./generate-media.mjs";
import { adminClient, clearDemo } from "./lib.mjs";

const FFPROBE = existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe";
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function durationOf(file) {
  const out = execFileSync(FFPROBE, [
    "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file,
  ], { encoding: "utf8" });
  return Math.round(parseFloat(out) * 100) / 100;
}

function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
/** A stable time 1–27 days ago for a key, so the feed interleaves creators. */
function agoFor(key) {
  const h = hash(key);
  return NOW - (1 + (h % 26)) * DAY - (h % 86400) * 1000;
}

async function check(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

async function upload(supabase, bucket, path, file, contentType) {
  await check(
    supabase.storage.from(bucket).upload(path, readFileSync(file), {
      contentType,
      cacheControl: "31536000",
      upsert: false,
    }),
    `upload ${bucket}/${path}`,
  );
}

async function createAccount(supabase, person, fields, joinedAt) {
  const email = `${person.handle}@${DEMO_EMAIL_DOMAIN}`;
  const { user } = await check(
    supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: { full_name: person.name },
    }),
    `create user ${email}`,
  );
  const avatarPath = `${user.id}/avatar-${randomUUID()}.jpg`;
  await upload(supabase, "avatars", avatarPath, join(DIRS.avatars, `${person.handle}.jpg`), "image/jpeg");
  await check(
    supabase
      .from("profiles")
      .update({
        name: person.name,
        country: person.country,
        city: person.city,
        timezone: person.timezone,
        avatar_url: avatarPath,
        is_demo: true,
        created_at: new Date(joinedAt).toISOString(),
        ...fields,
      })
      .eq("id", user.id),
    `update profile ${email}`,
  );
  return user.id;
}

async function insertReel(supabase, userId, creator, reel, key, title, createdAt) {
  const id = randomUUID();
  const video = join(DIRS.reels, `${key}.mp4`);
  const storagePath = `${userId}/${id}.mp4`;
  const posterPath = `${userId}/posters/${id}.jpg`;
  await upload(supabase, "reels", storagePath, video, "video/mp4");
  await upload(supabase, "reels", posterPath, join(DIRS.posters, `${key}.jpg`), "image/jpeg");
  await check(
    supabase.from("reels").insert({
      id,
      editor_id: userId,
      storage_path: storagePath,
      poster_path: posterPath,
      title,
      niche: reel.niche,
      style: reel.style,
      format: "short",
      discipline: reel.discipline ?? creator.primary,
      duration_s: durationOf(video),
      status: "live",
      created_at: new Date(createdAt).toISOString(),
    }),
    `insert reel ${key}`,
  );
  return id;
}

async function main() {
  const { supabase, apiUrl } = adminClient();
  console.log(`Seeding demo data into ${apiUrl}`);

  console.log("1/3 Generating media (cached files are reused)…");
  generateAll({ log: () => {} });
  console.log(`    ${(mediaTotalBytes() / 1024 / 1024).toFixed(1)} MB of media in scripts/seed/.cache/`);

  console.log("2/3 Clearing existing demo accounts…");
  await clearDemo(supabase, (m) => console.log(`    ${m}`));

  console.log("3/3 Creating accounts, uploading media, inserting reels…");
  let reelCount = 0;
  let pairCount = 0;
  for (const c of CREATORS) {
    const reelTimes = c.reels.map((r) => agoFor(r.key));
    const joinedAt = Math.min(...reelTimes) - 3 * DAY;
    const userId = await createAccount(supabase, c, { role: "editor" }, joinedAt);
    await check(
      supabase.from("editor_profiles").insert({
        user_id: userId,
        handle: c.handle,
        headline: c.headline,
        bio: c.bio,
        niches: c.niches,
        styles: c.styles,
        tools: c.tools,
        languages: c.languages,
        rate_min_cents: c.rate,
        turnaround_days: c.turnaround,
        availability: c.availability,
        primary_discipline: c.primary,
        secondary_disciplines: c.secondary,
        created_at: new Date(joinedAt).toISOString(),
      }),
      `insert editor profile ${c.handle}`,
    );
    for (const [i, r] of c.reels.entries()) {
      const at = reelTimes[i];
      let beforeId = null;
      if (r.before) {
        beforeId = await insertReel(supabase, userId, c, r, `${r.key}-before`, `${r.title} (raw)`, at - 60 * 60 * 1000);
        reelCount++;
      }
      const afterId = await insertReel(supabase, userId, c, r, r.key, r.title, at);
      reelCount++;
      if (beforeId) {
        await check(
          supabase.from("reel_pairs").insert({
            before_reel_id: beforeId,
            after_reel_id: afterId,
            created_at: new Date(at).toISOString(),
          }),
          `pair ${r.key}`,
        );
        pairCount++;
      }
    }
    console.log(`    ✓ @${c.handle} (${c.primary}, ${c.city}, ${c.country}) — ${c.reels.length} reels`);
  }
  for (const a of AGENCIES) {
    const reelTimes = a.reels.map((r) => agoFor(r.key));
    const joinedAt = Math.min(...reelTimes) - 5 * DAY;
    const userId = await createAccount(supabase, a, { role: "agency" }, joinedAt);
    await check(
      supabase.from("editor_profiles").insert({
        user_id: userId,
        kind: "agency",
        handle: a.handle,
        headline: a.headline,
        bio: a.bio,
        niches: a.niches,
        styles: a.styles,
        tools: a.tools,
        languages: a.languages,
        services: a.services,
        team_size: a.teamSize,
        budget_min_cents: a.budgetMin,
        budget_max_cents: a.budgetMax,
        website: a.website,
        other_countries: a.otherCountries,
        turnaround_days: a.turnaround,
        availability: a.availability,
        primary_discipline: a.primary,
        secondary_disciplines: a.secondary,
        created_at: new Date(joinedAt).toISOString(),
      }),
      `insert agency profile ${a.handle}`,
    );
    for (const r of a.reels) {
      await insertReel(supabase, userId, a, r, r.key, r.title, agoFor(r.key));
      reelCount++;
    }
    console.log(`    ✓ agency @${a.handle} (${a.services.length} services, ${a.city}, ${a.country}) — ${a.reels.length} reels`);
  }
  for (const h of HIRERS) {
    const userId = await createAccount(supabase, h, { role: "hirer", company: h.company }, NOW - 20 * DAY);
    if (h.needs) {
      // embedded by the AI backfill below
      await check(
        supabase.from("hirer_needs").insert({
          hirer_id: userId,
          description: h.needs.description,
          disciplines: h.needs.disciplines,
          talent_kind: h.needs.talentKind,
          budget_min_cents: h.needs.budgetMin,
          budget_max_cents: h.needs.budgetMax,
          share_with_creators: true,
        }),
        `insert hirer needs ${h.handle}`,
      );
    }
    console.log(`    ✓ hirer ${h.name} (${h.company}, ${h.city}, ${h.country})${h.needs ? " + needs" : ""}`);
  }

  const byDiscipline = {};
  for (const c of CREATORS) byDiscipline[c.primary] = (byDiscipline[c.primary] ?? 0) + 1;
  const countries = new Set([...CREATORS, ...AGENCIES, ...HIRERS].map((p) => p.country));
  console.log("\nDone.");
  console.log(`  Creators: ${CREATORS.length} (${Object.entries(byDiscipline).map(([d, n]) => `${d} ${n}`).join(", ")})`);
  console.log(`  Agencies: ${AGENCIES.length} (${AGENCIES.map((a) => a.country).join(", ")})`);
  console.log(`  Hirers:   ${HIRERS.length} (${HIRERS.filter((h) => h.needs).length} with hiring needs)`);
  console.log(`  Countries: ${countries.size} (${[...countries].join(", ")})`);
  console.log(`  Reels:    ${reelCount} rows (${reelCount - pairCount} in the feed + ${pairCount} "before" clips), ${pairCount} before/after pairs`);
  console.log(`  Sign in:  <handle>@${DEMO_EMAIL_DOMAIN} via magic link (local inbox). All accounts are is_demo = true.`);
  console.log("  Remove with: npm run db:seed:clear");

  if (process.argv.includes("--no-backfill")) {
    console.log("\nSkipped the AI backfill. Run it with: npm run ai:backfill");
    return;
  }
  console.log("\nRunning the AI embedding backfill (npm run ai:backfill)…");
  const backfill = join(dirname(fileURLToPath(import.meta.url)), "..", "ai", "backfill.mjs");
  execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", backfill], { stdio: "inherit" });
}

main().catch((err) => {
  console.error(`✗ ${err.message ?? err}`);
  process.exit(1);
});
