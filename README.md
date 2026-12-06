# Video editor marketplace

A reel-first hiring marketplace for video editors. Clients browse editors by their reels — the work comes first — then hire, brief and pay them in one place.

**Status:** Sprint 0 — Next.js starter with design tokens.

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

## Design tokens

Defined in `src/app/globals.css` (Tailwind v4 `@theme`), usable as utilities such as `bg-surface`, `text-text-muted`, `bg-accent text-on-accent`, `rounded-xl`.

| Token | Value |
| --- | --- |
| `bg` | `#0E0E10` |
| `surface` | `#1A1A1F` |
| `border` | `#2A2A31` |
| `text` | `#F4F4F5` |
| `text-muted` | `#A1A1AA` |
| `accent` / `on-accent` | `#D4F55A` / `#0E0E10` |
| `danger` | `#F87171` |
| `success` | `#4ADE80` |

- Fonts: Space Grotesk 600–700 (`font-display`), Inter (`font-sans`, body), via `next/font`.
- Radii: `rounded-sm` 8, `rounded-md` 12, `rounded-lg` 14, `rounded-xl` 20, `rounded-pill` 999.
- Spacing base: 4px.
