-- Sprint 4: AI matchmaking (pgvector, local 384-dim embeddings)

create extension if not exists vector with schema extensions;

------------------------------------------------------------------------------
-- Creator embeddings: kept in their own table with RLS on and NO policies, so no
-- client can read vectors directly; matching runs in SECURITY DEFINER functions.
------------------------------------------------------------------------------
create table public.creator_embeddings (
  user_id uuid primary key references public.editor_profiles (user_id) on delete cascade,
  embedding extensions.vector(384) not null,
  content_hash text not null,                -- skip re-embedding when the source text is unchanged
  embedding_updated_at timestamptz not null default now()
);
alter table public.creator_embeddings enable row level security;
create index creator_embeddings_hnsw on public.creator_embeddings
  using hnsw (embedding extensions.vector_cosine_ops);

-- creators may write their own embedding (computed server-side in their session)
create policy "creators upsert their own embedding" on public.creator_embeddings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "creators update their own embedding" on public.creator_embeddings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Hirer needs: what a hirer is looking for (free text + structured hints)
------------------------------------------------------------------------------
create table public.hirer_needs (
  hirer_id uuid primary key references public.profiles (id) on delete cascade,
  description text not null check (char_length(description) between 1 and 2000),
  disciplines text[] not null default '{}',
  budget_min_cents integer check (budget_min_cents is null or budget_min_cents >= 0),
  budget_max_cents integer check (budget_max_cents is null or budget_max_cents >= 0),
  share_with_creators boolean not null default true,  -- matching creators may see the description
  embedding extensions.vector(384),
  content_hash text,
  embedding_updated_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger hirer_needs_set_updated_at before update on public.hirer_needs
  for each row execute function public.set_updated_at();
create index hirer_needs_hnsw on public.hirer_needs using hnsw (embedding extensions.vector_cosine_ops);

alter table public.hirer_needs enable row level security;
create policy "hirers read their own needs" on public.hirer_needs for select to authenticated
  using (hirer_id = (select auth.uid()));
create policy "hirers add their own needs" on public.hirer_needs for insert to authenticated
  with check (hirer_id = (select auth.uid()));
create policy "hirers update their own needs" on public.hirer_needs for update to authenticated
  using (hirer_id = (select auth.uid())) with check (hirer_id = (select auth.uid()));
create policy "hirers delete their own needs" on public.hirer_needs for delete to authenticated
  using (hirer_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Hire request embeddings (same privacy rule as creator embeddings)
------------------------------------------------------------------------------
create table public.hire_request_embeddings (
  request_id uuid primary key references public.hire_requests (id) on delete cascade,
  embedding extensions.vector(384) not null,
  embedding_updated_at timestamptz not null default now()
);
alter table public.hire_request_embeddings enable row level security;
create policy "hirers embed their own requests" on public.hire_request_embeddings
  for insert to authenticated
  with check (exists (select 1 from public.hire_requests r where r.id = request_id and r.hirer_id = (select auth.uid())));

------------------------------------------------------------------------------
-- Cache for AI-written match explanations (24 h, per user + match set)
------------------------------------------------------------------------------
create table public.ai_match_cache (
  user_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null,
  cache_key text not null,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, feature, cache_key)
);
alter table public.ai_match_cache enable row level security;
create policy "users read their own cache" on public.ai_match_cache for select to authenticated
  using (user_id = (select auth.uid()));
create policy "users write their own cache" on public.ai_match_cache for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "users refresh their own cache" on public.ai_match_cache for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

------------------------------------------------------------------------------
-- Matching functions. They run as the definer so they can read vectors, but only
-- ever use the CALLER's own vector (auth.uid()) and only return ids + similarity
-- (+ a hirer's description when that hirer chose to share it).
------------------------------------------------------------------------------
create function public.match_creators_for_me(
  p_limit integer default 30,
  p_include_demo boolean default true,
  p_query extensions.vector(384) default null   -- optional ad-hoc query (e.g. onboarding text before saving)
) returns table (user_id uuid, similarity double precision)
language sql stable security definer set search_path = '' as $$
  with q as (
    select coalesce(p_query, (select n.embedding from public.hirer_needs n where n.hirer_id = auth.uid())) as v
  )
  select ce.user_id, 1 - (ce.embedding operator(extensions.<=>) q.v) as similarity
  from public.creator_embeddings ce
  cross join q
  join public.profiles p on p.id = ce.user_id
  where q.v is not null
    and auth.uid() is not null
    and ce.user_id <> auth.uid()
    and (p_include_demo or not p.is_demo)
  order by ce.embedding operator(extensions.<=>) q.v
  limit least(greatest(p_limit, 1), 100);
$$;

create function public.match_hirers_for_me(
  p_limit integer default 20,
  p_include_demo boolean default true
) returns table (
  hirer_id uuid, similarity double precision, description text, disciplines text[],
  budget_min_cents integer, budget_max_cents integer
)
language sql stable security definer set search_path = '' as $$
  with q as (select ce.embedding as v from public.creator_embeddings ce where ce.user_id = auth.uid())
  select n.hirer_id, 1 - (n.embedding operator(extensions.<=>) q.v), n.description, n.disciplines,
         n.budget_min_cents, n.budget_max_cents
  from public.hirer_needs n
  cross join q
  join public.profiles p on p.id = n.hirer_id
  where n.embedding is not null and n.share_with_creators
    and n.hirer_id <> auth.uid()
    and (p_include_demo or not p.is_demo)
  order by n.embedding operator(extensions.<=>) q.v
  limit least(greatest(p_limit, 1), 100);
$$;

revoke all on function public.match_creators_for_me(integer, boolean, extensions.vector) from public, anon;
revoke all on function public.match_hirers_for_me(integer, boolean) from public, anon;
grant execute on function public.match_creators_for_me(integer, boolean, extensions.vector) to authenticated;
grant execute on function public.match_hirers_for_me(integer, boolean) to authenticated;
