-- Feedback from testers (friends trying the app). Anyone can send; only admins can read.
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text check (email is null or char_length(email) <= 320),
  kind text not null default 'idea' check (kind in ('bug', 'idea', 'love', 'other')),
  message text not null check (char_length(message) between 1 and 4000),
  page text check (page is null or char_length(page) <= 500),
  user_agent text check (user_agent is null or char_length(user_agent) <= 500),
  created_at timestamptz not null default now()
);

create index feedback_created_at_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "Anyone can send feedback as themselves"
  on public.feedback for insert to anon, authenticated
  with check (user_id is null or user_id = auth.uid());

create policy "Admins read feedback"
  on public.feedback for select to authenticated
  using (public.is_admin());

grant insert on public.feedback to anon, authenticated;
grant select on public.feedback to authenticated;
