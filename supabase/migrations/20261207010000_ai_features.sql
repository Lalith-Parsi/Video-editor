-- Sprint 5: AI features (replies, held requests, moderation flags, reel fingerprints, price stats)

-- Replies on hire requests (the creator/agency answers; AI can draft it)
alter table public.hire_requests
  add column reply text check (char_length(reply) <= 4000),
  add column replied_at timestamptz,
  add column held_for_review boolean not null default false;

-- Allow the recipient to set reply/replied_at together with (or after) answering;
-- held_for_review is server/admin only.
create or replace function public.guard_hire_request_update() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (new.hirer_id, new.editor_id, new.package, new.description, new.budget_cents,
      new.deadline, new.message, new.footage_url, new.created_at, new.discipline,
      new.target_kind, new.project_scope, new.services_needed, new.budget_max_cents, new.timeline,
      new.held_for_review)
     is distinct from
     (old.hirer_id, old.editor_id, old.package, old.description, old.budget_cents,
      old.deadline, old.message, old.footage_url, old.created_at, old.discipline,
      old.target_kind, old.project_scope, old.services_needed, old.budget_max_cents, old.timeline,
      old.held_for_review) then
    raise exception 'Only the status or reply of a hire request can change' using errcode = '42501';
  end if;
  if (new.reply, new.replied_at) is distinct from (old.reply, old.replied_at)
     and auth.uid() is distinct from old.editor_id then
    raise exception 'Only the recipient can reply' using errcode = '42501';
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

-- Held requests are hidden from the recipient until an admin releases them
drop policy "parties read their requests" on public.hire_requests;
create policy "parties read their requests" on public.hire_requests for select to authenticated
  using (
    (select auth.uid()) = hirer_id
    or ((select auth.uid()) = editor_id and not held_for_review)
  );

-- Admins: role 'admin' (set only by the service role / SQL)
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- Trust & safety flags (never auto-delete; admins review)
create table public.ai_flags (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('hire_request', 'profile', 'reel', 'message')),
  subject_id text not null,
  subject_user_id uuid references public.profiles (id) on delete set null,
  category text not null,          -- spam | scam | off_platform_payment | abuse | duplicate_reel | other
  confidence numeric(3, 2) not null check (confidence between 0 and 1),
  source text not null,            -- 'claude' | 'rules' | 'phash'
  details text,
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  reviewed_by uuid references public.profiles (id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index ai_flags_open_idx on public.ai_flags (status, created_at desc);
alter table public.ai_flags enable row level security;
create policy "admins read flags" on public.ai_flags for select to authenticated using (public.is_admin());
create policy "admins update flags" on public.ai_flags for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "server records flags for the acting user" on public.ai_flags for insert to authenticated
  with check (true);

-- admins can release held requests
create policy "admins read all requests" on public.hire_requests for select to authenticated using (public.is_admin());
create policy "admins update requests" on public.hire_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Perceptual fingerprints of reel frames (duplicate / stolen reel detection)
create table public.reel_fingerprints (
  reel_id uuid primary key references public.reels (id) on delete cascade,
  editor_id uuid not null references public.editor_profiles (user_id) on delete cascade,
  hashes text[] not null,          -- 64-bit dHash per sampled frame, hex
  created_at timestamptz not null default now()
);
alter table public.reel_fingerprints enable row level security;
create policy "owners add fingerprints" on public.reel_fingerprints for insert to authenticated
  with check (editor_id = (select auth.uid()));
create policy "admins read fingerprints" on public.reel_fingerprints for select to authenticated using (public.is_admin());

-- Returns reels by OTHER editors whose frames are within p_max_distance bits of the given hashes
create function public.similar_reels(p_hashes text[], p_max_distance integer default 6)
returns table (reel_id uuid, editor_id uuid, min_distance integer)
language sql stable security definer set search_path = '' as $$
  select f.reel_id, f.editor_id, min(bit_count(('x' || a)::bit(64) # ('x' || b)::bit(64)))::integer
  from public.reel_fingerprints f, unnest(f.hashes) a, unnest(p_hashes) b
  where f.editor_id <> auth.uid()
  group by f.reel_id, f.editor_id
  having min(bit_count(('x' || a)::bit(64) # ('x' || b)::bit(64))) <= p_max_distance;
$$;
revoke all on function public.similar_reels(text[], integer) from public, anon;
grant execute on function public.similar_reels(text[], integer) to authenticated;

-- Price guidance: percentiles from creator rates and hire request budgets (numbers come from SQL only)
create function public.price_stats(
  p_discipline text default null,
  p_country text default null,
  p_kind text default 'creator'
) returns table (source text, sample_size integer, p25_cents integer, p50_cents integer, p75_cents integer)
language sql stable security definer set search_path = '' as $$
  select 'rates', count(*)::integer,
         percentile_cont(0.25) within group (order by e.rate_min_cents)::integer,
         percentile_cont(0.5) within group (order by e.rate_min_cents)::integer,
         percentile_cont(0.75) within group (order by e.rate_min_cents)::integer
  from public.editor_profiles e join public.profiles p on p.id = e.user_id
  where e.rate_min_cents is not null and e.kind = coalesce(p_kind, e.kind)
    and (p_discipline is null or e.primary_discipline = p_discipline or p_discipline = any (e.secondary_disciplines))
    and (p_country is null or p.country = p_country)
  union all
  select 'budgets', count(*)::integer,
         percentile_cont(0.25) within group (order by r.budget_cents)::integer,
         percentile_cont(0.5) within group (order by r.budget_cents)::integer,
         percentile_cont(0.75) within group (order by r.budget_cents)::integer
  from public.hire_requests r
  where r.budget_cents is not null and r.target_kind = coalesce(p_kind, r.target_kind)
    and (p_discipline is null or r.discipline = p_discipline);
$$;
grant execute on function public.price_stats(text, text, text) to anon, authenticated;
