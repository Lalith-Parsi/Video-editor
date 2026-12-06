-- Sprint 2: reels, before/after pairs, saves, hire requests, storage buckets

------------------------------------------------------------------------------
-- Reels
------------------------------------------------------------------------------
create type public.reel_format as enum ('short', 'long');
create type public.reel_status as enum ('processing', 'live', 'removed');

create table public.reels (
  id uuid primary key default gen_random_uuid(),
  editor_id uuid not null references public.editor_profiles (user_id) on delete cascade,
  storage_path text,                       -- object path in the "reels" bucket (null for link-only reels)
  title text not null check (char_length(title) between 1 and 100),
  niche text check (char_length(niche) <= 40),
  style text check (char_length(style) <= 40),
  format public.reel_format not null default 'short',
  duration_s numeric(7, 2) check (duration_s is null or duration_s > 0),
  poster_path text,                        -- object path in the "reels" bucket
  source_url text check (source_url is null or source_url ~ '^https://'),
  status public.reel_status not null default 'live',
  created_at timestamptz not null default now(),
  check (storage_path is not null or source_url is not null)
);
create index reels_editor_created_idx on public.reels (editor_id, created_at desc);
create index reels_live_created_idx on public.reels (created_at desc) where status = 'live';

-- before/after: the "after" reel is the one shown in feeds; "before" is the raw footage
create table public.reel_pairs (
  before_reel_id uuid not null references public.reels (id) on delete cascade,
  after_reel_id uuid not null unique references public.reels (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (before_reel_id, after_reel_id),
  check (before_reel_id <> after_reel_id)
);

-- Free plan limits, enforced in the database so every client obeys them
create function public.enforce_reel_limits() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  editor_plan text;
  live_count int;
begin
  select plan into editor_plan from public.editor_profiles where user_id = new.editor_id;
  if coalesce(editor_plan, 'free') = 'free' then
    if new.duration_s is not null and new.duration_s > 60 then
      raise exception 'Free plan reels can be at most 60 seconds' using errcode = 'P0001', hint = 'reel_too_long';
    end if;
    if tg_op = 'INSERT' then
      select count(*) into live_count from public.reels
        where editor_id = new.editor_id and status <> 'removed';
      if live_count >= 10 then
        raise exception 'Free plan editors can have at most 10 reels' using errcode = 'P0001', hint = 'reel_limit';
      end if;
    end if;
  end if;
  -- editors can't fake moderation states
  if current_user in ('anon', 'authenticated') and new.status = 'processing'
     and (tg_op = 'INSERT' or old.status <> 'processing') then
    new.status := 'live';
  end if;
  return new;
end;
$$;

create trigger reels_enforce_limits
  before insert or update on public.reels
  for each row execute function public.enforce_reel_limits();

-- both reels in a pair must belong to the same editor
create function public.check_reel_pair() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select editor_id from public.reels where id = new.before_reel_id)
     is distinct from (select editor_id from public.reels where id = new.after_reel_id) then
    raise exception 'Both reels in a before/after pair must belong to the same editor';
  end if;
  return new;
end;
$$;

create trigger reel_pairs_same_editor
  before insert or update on public.reel_pairs
  for each row execute function public.check_reel_pair();

alter table public.reels enable row level security;
alter table public.reel_pairs enable row level security;

create policy "live reels are public; owners see all of theirs"
  on public.reels for select
  using (status = 'live' or editor_id = (select auth.uid()));
create policy "editors add their own reels"
  on public.reels for insert to authenticated
  with check (editor_id = (select auth.uid()));
create policy "editors update their own reels"
  on public.reels for update to authenticated
  using (editor_id = (select auth.uid()))
  with check (editor_id = (select auth.uid()));
create policy "editors delete their own reels"
  on public.reels for delete to authenticated
  using (editor_id = (select auth.uid()));

create policy "pairs are readable when the after reel is"
  on public.reel_pairs for select
  using (exists (select 1 from public.reels r where r.id = after_reel_id));
create policy "editors pair their own reels"
  on public.reel_pairs for insert to authenticated
  with check (exists (select 1 from public.reels r where r.id = after_reel_id and r.editor_id = (select auth.uid())));
create policy "editors unpair their own reels"
  on public.reel_pairs for delete to authenticated
  using (exists (select 1 from public.reels r where r.id = after_reel_id and r.editor_id = (select auth.uid())));

------------------------------------------------------------------------------
-- Saves (shortlist)
------------------------------------------------------------------------------
create table public.saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  editor_id uuid not null references public.editor_profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, editor_id)
);
create index saves_user_created_idx on public.saves (user_id, created_at desc);

alter table public.saves enable row level security;
create policy "users read their own saves" on public.saves for select to authenticated
  using (user_id = (select auth.uid()));
create policy "users add their own saves" on public.saves for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "users remove their own saves" on public.saves for delete to authenticated
  using (user_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Hire requests (no payments yet)
------------------------------------------------------------------------------
create type public.hire_status as enum ('new', 'accepted', 'declined', 'withdrawn');

create table public.hire_requests (
  id uuid primary key default gen_random_uuid(),
  hirer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  editor_id uuid not null references public.editor_profiles (user_id) on delete cascade,
  package text check (char_length(package) <= 120),
  description text check (char_length(description) <= 4000),
  budget_cents integer check (budget_cents is null or budget_cents >= 0),
  deadline date,
  message text not null check (char_length(message) between 1 and 4000),
  footage_url text check (footage_url is null or footage_url ~ '^https?://'),
  status public.hire_status not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (hirer_id <> editor_id)
);
create index hire_requests_editor_idx on public.hire_requests (editor_id, created_at desc);
create index hire_requests_hirer_idx on public.hire_requests (hirer_id, created_at desc);

create trigger hire_requests_set_updated_at
  before update on public.hire_requests
  for each row execute function public.set_updated_at();

-- Through the API only the status may change, and only along allowed transitions:
--   editor: new -> accepted | declined      hirer: new -> withdrawn
create function public.guard_hire_request_update() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (new.hirer_id, new.editor_id, new.package, new.description, new.budget_cents,
      new.deadline, new.message, new.footage_url, new.created_at)
     is distinct from
     (old.hirer_id, old.editor_id, old.package, old.description, old.budget_cents,
      old.deadline, old.message, old.footage_url, old.created_at) then
    raise exception 'Only the status of a hire request can change' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if old.status <> 'new' then
      raise exception 'This request has already been answered' using errcode = '42501';
    end if;
    if auth.uid() = old.editor_id and new.status in ('accepted', 'declined') then
      return new;
    end if;
    if auth.uid() = old.hirer_id and new.status = 'withdrawn' then
      return new;
    end if;
    raise exception 'That status change is not allowed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger hire_requests_guard_update
  before update on public.hire_requests
  for each row execute function public.guard_hire_request_update();

alter table public.hire_requests enable row level security;
create policy "parties read their requests" on public.hire_requests for select to authenticated
  using ((select auth.uid()) in (hirer_id, editor_id));
create policy "signed-in users send requests" on public.hire_requests for insert to authenticated
  with check (hirer_id = (select auth.uid()) and status = 'new');
create policy "parties update their requests" on public.hire_requests for update to authenticated
  using ((select auth.uid()) in (hirer_id, editor_id))
  with check ((select auth.uid()) in (hirer_id, editor_id));

------------------------------------------------------------------------------
-- Storage buckets: files live under "<user id>/..." and only that user can write there
------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp']),
  ('reels', 'reels', true, 100 * 1024 * 1024,
    array['video/mp4', 'video/webm', 'video/quicktime', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "users upload to their own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'reels')
    and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "users update their own files" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'reels') and owner_id = (select auth.uid()::text))
  with check (bucket_id in ('avatars', 'reels')
    and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "users delete their own files" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'reels') and owner_id = (select auth.uid()::text));
create policy "users list their own files" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'reels') and owner_id = (select auth.uid()::text));
