#!/usr/bin/env node
// Computes local embeddings for AI matching in the LOCAL Supabase:
//   - creator_embeddings for every editor_profiles row (creators and agencies)
//   - hirer_needs.embedding for every hirer's saved needs
//   - hire_request_embeddings for hire requests that don't have one yet
// Rows whose content_hash is unchanged are skipped. Model: all-MiniLM-L6-v2 (q8), cached
// in ./.cache/models. Imports the app's own text builders, so it needs type stripping.
// Usage: npm run ai:backfill

import { join } from "node:path";
import { pipeline, env } from "@huggingface/transformers";
import { adminClient } from "../seed/lib.mjs";
import {
  TALENT_TEXT_COLUMNS,
  hirerNeedsEmbeddingText,
  talentEmbeddingText,
} from "../../src/lib/ai/profile-text.ts";
import {
  EMBEDDING_MODEL,
  contentHash,
  toPgVector,
} from "../../src/lib/ai/vector-utils.ts";

const BATCH = 16;

async function check(promise, what) {
  const { data, error } = await promise;
  if (error) throw new Error(`${what}: ${error.message}`);
  return data;
}

let extractor;
async function embed(texts) {
  if (texts.length === 0) return [];
  if (!extractor) {
    env.cacheDir = join(process.cwd(), ".cache", "models");
    extractor = await pipeline("feature-extraction", EMBEDDING_MODEL, { dtype: "q8" });
  }
  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const res = await extractor(texts.slice(i, i + BATCH), { pooling: "mean", normalize: true });
    out.push(...res.tolist());
  }
  return out;
}

async function backfillTalent(supabase) {
  const profiles = await check(
    supabase.from("editor_profiles").select(TALENT_TEXT_COLUMNS),
    "read editor_profiles",
  );
  const reels = await check(
    supabase.from("reels").select("editor_id, title, niche, style, created_at").eq("status", "live").order("created_at", { ascending: false }),
    "read reels",
  );
  const existing = await check(
    supabase.from("creator_embeddings").select("user_id, content_hash"),
    "read creator_embeddings",
  );
  const reelsBy = new Map();
  for (const r of reels) {
    const list = reelsBy.get(r.editor_id) ?? [];
    if (list.length < 8) list.push(r);
    reelsBy.set(r.editor_id, list);
  }
  const hashBy = new Map(existing.map((e) => [e.user_id, e.content_hash]));

  const todo = [];
  for (const p of profiles) {
    const text = talentEmbeddingText(p, reelsBy.get(p.user_id) ?? []);
    const hash = contentHash(text);
    if (hashBy.get(p.user_id) !== hash) todo.push({ id: p.user_id, kind: p.kind, text, hash });
  }
  const vectors = await embed(todo.map((t) => t.text));
  const now = new Date().toISOString();
  if (todo.length) {
    await check(
      supabase.from("creator_embeddings").upsert(
        todo.map((t, i) => ({
          user_id: t.id,
          embedding: toPgVector(vectors[i]),
          content_hash: t.hash,
          embedding_updated_at: now,
        })),
      ),
      "upsert creator_embeddings",
    );
  }
  const agencies = todo.filter((t) => t.kind === "agency").length;
  return { total: profiles.length, embedded: todo.length, agencies, skipped: profiles.length - todo.length };
}

async function backfillNeeds(supabase) {
  const rows = await check(
    supabase.from("hirer_needs").select("hirer_id, description, disciplines, content_hash, embedding_updated_at"),
    "read hirer_needs",
  );
  const todo = [];
  for (const n of rows) {
    const text = hirerNeedsEmbeddingText(n);
    const hash = contentHash(text);
    if (n.content_hash !== hash || !n.embedding_updated_at) todo.push({ id: n.hirer_id, text, hash });
  }
  const vectors = await embed(todo.map((t) => t.text));
  const now = new Date().toISOString();
  for (const [i, t] of todo.entries()) {
    await check(
      supabase
        .from("hirer_needs")
        .update({ embedding: toPgVector(vectors[i]), content_hash: t.hash, embedding_updated_at: now })
        .eq("hirer_id", t.id),
      `update hirer_needs ${t.id}`,
    );
  }
  return { total: rows.length, embedded: todo.length, skipped: rows.length - todo.length };
}

async function backfillRequests(supabase) {
  const requests = await check(
    supabase.from("hire_requests").select("id, description, project_scope, message, discipline"),
    "read hire_requests",
  );
  const done = new Set(
    (await check(supabase.from("hire_request_embeddings").select("request_id"), "read hire_request_embeddings")).map(
      (r) => r.request_id,
    ),
  );
  const todo = requests
    .filter((r) => !done.has(r.id))
    .map((r) => ({
      id: r.id,
      text: hirerNeedsEmbeddingText({
        description: [r.project_scope, r.description, r.message].filter(Boolean).join(" "),
        disciplines: r.discipline ? [r.discipline] : [],
      }),
    }))
    .filter((t) => t.text.trim());
  const vectors = await embed(todo.map((t) => t.text));
  if (todo.length) {
    await check(
      supabase.from("hire_request_embeddings").upsert(
        todo.map((t, i) => ({ request_id: t.id, embedding: toPgVector(vectors[i]) })),
      ),
      "insert hire_request_embeddings",
    );
  }
  return { total: requests.length, embedded: todo.length, skipped: requests.length - todo.length };
}

async function main() {
  const { supabase, apiUrl } = adminClient(); // refuses anything but 127.0.0.1/localhost
  console.log(`AI backfill (${EMBEDDING_MODEL}) into ${apiUrl}`);
  const talent = await backfillTalent(supabase);
  console.log(`  Talent profiles: ${talent.total} (embedded ${talent.embedded}, of which ${talent.agencies} agencies; unchanged ${talent.skipped})`);
  const needs = await backfillNeeds(supabase);
  console.log(`  Hirer needs:     ${needs.total} (embedded ${needs.embedded}; unchanged ${needs.skipped})`);
  const requests = await backfillRequests(supabase);
  console.log(`  Hire requests:   ${requests.total} (embedded ${requests.embedded}; already had one ${requests.skipped})`);
}

main().catch((err) => {
  console.error(`✗ ${err.message ?? err}`);
  process.exit(1);
});
