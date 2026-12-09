-- Everyone who joins the waitlist is promised 100 knots (Ritmo's in-app currency) for when the app opens.
-- Stored per sign-up so the promise can be honoured later; existing rows get the same 100.
alter table public.waitlist
  add column founding_knots integer not null default 100 check (founding_knots >= 0);
