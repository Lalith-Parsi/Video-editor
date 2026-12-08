# Ritmo.ai

Ritmo.ai is a reel-first hiring marketplace for video editors. Clients browse editors by their reels — the work comes first — then hire, brief and pay them in one place.

**Status:** Sprint 2 — reels, reel player, profile photos and hiring (local Supabase, no payments yet).

- Plan: https://claude.ai/artifact/Ako91FpWHyf7WC6oDevxob
- Roadmap: https://claude.ai/artifact/VgVjrmYPpk6ZezjEpdoFPW

## Planned stack

| Area | Choice |
| --- | --- |
| Web app | Next.js (App Router, TypeScript, Tailwind CSS) |
| Database & auth | Supabase Postgres |
| Video hosting & playback | Cloudflare Stream |
| Payments & payouts | Stripe Connect |
| Background jobs | Inngest |

## Getting started

```bash
npm install
cp .env.example .env.local   # fill in values as services are added
npm run dev
```

Open http://localhost:3000.

### Local database (Supabase)

Needs Docker Desktop running.

```bash
npm run db:start     # Postgres, Auth, REST, Realtime, Storage, Mailpit
npx supabase status -o env   # copy API_URL and ANON_KEY into .env.local
npm run db:stop
```

`db:start` skips Studio, logs/analytics, image resizing, edge functions and the pooler to save disk space. Use `npm run db:start:full` for everything (Studio at http://127.0.0.1:54323).

Other scripts: `npm run build`, `npm run lint`.

## Trying Sprint 1 locally

1. `npm run db:start`, then `npm run db:reset` to apply migrations.
2. `npx supabase status -o env` and put `API_URL` / `ANON_KEY` into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. `npm run dev -- -H 127.0.0.1` and open **http://127.0.0.1:3000** (use 127.0.0.1, not localhost, so the sign-in cookie and the email link match).
4. Sign in with any email. The magic link lands in the local inbox at http://127.0.0.1:54324.
5. Pick **editor**, fill in the profile, and you land on your public page at `/@yourhandle`.

### What's in it

- **Auth:** email magic link via `@supabase/ssr`; session refresh in `src/proxy.ts` (Next 16's middleware); `/login`, `/auth/callback`, `POST /auth/signout`. Google sign-in code is in place but off: set `NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=true` and enable `auth.external.google` in `supabase/config.jsonc` with real credentials.
- **Onboarding:** `/onboarding/role` (editor or hirer, locked once chosen), `/onboarding/editor` (zod-validated; handles are unique, lowercase, 3–30 chars).
- **Public profile:** `/@handle` (rewritten to `/e/[handle]`).
- **Database:** `supabase/migrations/` — `profiles`, `editor_profiles`, `events`, a sign-up trigger, row-level security. Regenerate types with `npm run db:types`.

## Sprint 2: reels and hiring

- **Profile photos:** upload in editor onboarding or `/settings/profile`; cropped to a square in the browser and stored in the `avatars` bucket.
- **Reels:** `/studio/reels/new` (video ≤60 s and ≤100 MB on the free plan, or a YouTube/TikTok/Instagram link), `/studio/reels` (delete, before/after pairing). Limits are also enforced in the database (max 10 reels). Video access goes through `src/lib/media/video-storage.ts` so Cloudflare Stream can replace Supabase Storage later.
- **Reel player:** autoplays muted when in view (not with reduced motion), tap to play/pause, mute button, seekable progress bar, keys Space/K, M, ←/→, before/after toggle.
- **Hiring:** `/explore` feed and grid with niche/style/format filters, save editors (`/saved`), send a hire request (sign-in required), hirer view `/requests`, editor inbox `/studio/requests` with accept/decline. Editors get an email in the local inbox (http://127.0.0.1:54324). Payments and escrow come later.

## Demo data

With local Supabase running, `npm run db:seed` creates 12 fictional creators across all five disciplines and 12 countries (each with 2–3 reels, 5 of them with before/after pairs) plus 2 demo hirers. It is safe to re-run: existing demo accounts are cleared and recreated. `npm run db:seed:clear` removes them, including their files in the `avatars` and `reels` buckets.

- Every seeded account is flagged `profiles.is_demo = true` and uses an `@demo.ritmo.local` email (sign in with a magic link from the local inbox). **Clear demo data before launch.**
- The scripts only run against a local Supabase (`127.0.0.1`/`localhost`); they read the URL and service role key from `supabase status`.
- All media is generated locally with ffmpeg (abstract shapes and gradients labelled "DEMO"; no stock footage or real people) and cached in `scripts/seed/.cache/` (git-ignored). Regenerate it with `node scripts/seed/generate-media.mjs`. Names, handles and companies live in `scripts/seed/demo-data.mjs`.

## AI matchmaking

Hirers describe what they're hiring for (`/onboarding/needs`); creators, agencies and hirer needs are embedded locally with `all-MiniLM-L6-v2` (transformers.js, cached in `.cache/models`) and matched in Postgres with pgvector. Hirers see matches on `/recommendations` and `/onboarding/suggestions`; creators and agencies see hirers whose needs fit them.

- `npm run ai:backfill` embeds every talent profile, hirer need and hire request that is new or changed (local Supabase only). `npm run db:seed` runs it automatically at the end.
- Match reasons are rule-based by default. Set `ANTHROPIC_API_KEY` (or run `ant auth login`) to have Claude write them; the UI labels which kind you're seeing.
- Demo accounts are included in matches outside production; override with `AI_INCLUDE_DEMO=true|false`.

## Design tokens

Defined in `src/app/globals.css` (Tailwind v4 `@theme`), usable as utilities such as `bg-surface`, `text-text-muted`, `bg-accent text-on-accent`, `rounded-xl`.

| Token | Value |
| --- | --- |
| `bg` | `#FFF8F0` (cream) |
| `surface` | `#FFFFFF` |
| `border` | `#EADFD3` |
| `text` | `#202020` (charcoal) |
| `text-muted` | `#625B55` |
| `accent` / `on-accent` | `#FF6B35` (knot orange) / `#202020` |
| `danger` | `#C2410C` |
| `success` | `#15803D` |

- Fonts: Manrope 500–800 (`font-display`, and the `ritmo.ai` wordmark), DM Sans (`font-sans`, body), via `next/font`, matching the landing page. Logo: the Rhythm Knot (`public/rhythm-knot.png`, `src/app/icon.png`).
- Radii: `rounded-sm` 8, `rounded-md` 12, `rounded-lg` 14, `rounded-xl` 20, `rounded-pill` 999.
- Spacing base: 4px.
