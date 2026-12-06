-- Sprint 4b: agencies (a second kind of talent) + AI call log

------------------------------------------------------------------------------
-- Agencies reuse the talent profile (editor_profiles): kind = 'creator' | 'agency'.
-- That keeps reels, saves, hire requests, the inbox, RLS and AI matching shared.
-- profiles.name = agency name, profiles.avatar_url = logo, profiles.country/city/timezone = HQ.
------------------------------------------------------------------------------
alter type public.user_role add value if not exists 'agency';

alter table public.editor_profiles
  add column kind text not null default 'creator' check (kind in ('creator', 'agency')),
  add column services text[] not null default '{}',
  add column team_size text check (team_size in ('1-5', '6-15', '16-50', '51+')),
  add column budget_min_cents integer check (budget_min_cents is null or budget_min_cents >= 0),
  add column budget_max_cents integer check (budget_max_cents is null or budget_max_cents >= 0),
  add column website text check (website is null or website ~ '^https?://'),
  add column other_countries text[] not null default '{}',
  add constraint editor_profiles_budget_range check (
    budget_min_cents is null or budget_max_cents is null or budget_min_cents <= budget_max_cents
  );
create index editor_profiles_kind_idx on public.editor_profiles (kind);

-- Agency projects ask for more than a creator gig
alter table public.hire_requests
  add column target_kind text not null default 'creator' check (target_kind in ('creator', 'agency')),
  add column project_scope text check (char_length(project_scope) <= 4000),
  add column services_needed text[] not null default '{}',
  add column budget_max_cents integer check (budget_max_cents is null or budget_max_cents >= 0),
  add column timeline text check (char_length(timeline) <= 120);

-- target_kind always mirrors the recipient's kind
create function public.set_hire_request_target_kind() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select kind into new.target_kind from public.editor_profiles where user_id = new.editor_id;
  return new;
end;
$$;
create trigger hire_requests_set_target_kind before insert on public.hire_requests
  for each row execute function public.set_hire_request_target_kind();

-- Only the status may change through the API (now including the agency fields)
create or replace function public.guard_hire_request_update() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if (new.hirer_id, new.editor_id, new.package, new.description, new.budget_cents,
      new.deadline, new.message, new.footage_url, new.created_at, new.discipline,
      new.target_kind, new.project_scope, new.services_needed, new.budget_max_cents, new.timeline)
     is distinct from
     (old.hirer_id, old.editor_id, old.package, old.description, old.budget_cents,
      old.deadline, old.message, old.footage_url, old.created_at, old.discipline,
      old.target_kind, old.project_scope, old.services_needed, old.budget_max_cents, old.timeline) then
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

-- match_creators_for_me can filter by kind
drop function public.match_creators_for_me(integer, boolean, extensions.vector);
create function public.match_creators_for_me(
  p_limit integer default 30,
  p_include_demo boolean default true,
  p_query extensions.vector(384) default null,
  p_kind text default null          -- 'creator' | 'agency' | null for both
) returns table (user_id uuid, similarity double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select coalesce(p_query, (select n.embedding from public.hirer_needs n where n.hirer_id = auth.uid())) as v
  )
  select ce.user_id, 1 - (ce.embedding operator(extensions.<=>) q.v) as similarity
  from public.creator_embeddings ce
  cross join q
  join public.profiles p on p.id = ce.user_id
  join public.editor_profiles e on e.user_id = ce.user_id
  where q.v is not null
    and auth.uid() is not null
    and ce.user_id <> auth.uid()
    and (p_include_demo or not p.is_demo)
    and (p_kind is null or e.kind = p_kind)
  order by ce.embedding operator(extensions.<=>) q.v
  limit least(greatest(p_limit, 1), 100);
$$;
revoke all on function public.match_creators_for_me(integer, boolean, extensions.vector, text) from public, anon;
grant execute on function public.match_creators_for_me(integer, boolean, extensions.vector, text) to authenticated;

-- hirers can say whether they want creators, agencies or either
alter table public.hirer_needs
  add column talent_kind text not null default 'any' check (talent_kind in ('creator', 'agency', 'any'));

------------------------------------------------------------------------------
-- AI call log (cost + rate limiting). Users can read their own rows; inserts come from
-- the server in the user's session.
------------------------------------------------------------------------------
create table public.ai_calls (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  feature text not null,
  model text,
  input_tokens integer,
  output_tokens integer,
  duration_ms integer,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);
create index ai_calls_user_created_idx on public.ai_calls (user_id, created_at desc);
alter table public.ai_calls enable row level security;
create policy "users read their own ai calls" on public.ai_calls for select to authenticated
  using (user_id = (select auth.uid()));
create policy "users log their own ai calls" on public.ai_calls for insert to authenticated
  with check (user_id = (select auth.uid()));
