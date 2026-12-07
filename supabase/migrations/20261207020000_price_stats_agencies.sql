-- Price guidance: agencies are priced by their typical project minimum (budget_min_cents),
-- not by rate_min_cents (which agencies don't set). Creators keep using rate_min_cents and
-- hire request budgets keep using budget_cents. Same signature and grants as before.
create or replace function public.price_stats(
  p_discipline text default null,
  p_country text default null,
  p_kind text default 'creator'
) returns table (source text, sample_size integer, p25_cents integer, p50_cents integer, p75_cents integer)
language sql stable security definer set search_path = '' as $$
  with priced as (
    select case when e.kind = 'agency' then e.budget_min_cents else e.rate_min_cents end as cents
    from public.editor_profiles e join public.profiles p on p.id = e.user_id
    where e.kind = coalesce(p_kind, e.kind)
      and (p_discipline is null or e.primary_discipline = p_discipline or p_discipline = any (e.secondary_disciplines))
      and (p_country is null or p.country = p_country)
  )
  select 'rates', count(*)::integer,
         percentile_cont(0.25) within group (order by x.cents)::integer,
         percentile_cont(0.5) within group (order by x.cents)::integer,
         percentile_cont(0.75) within group (order by x.cents)::integer
  from priced x
  where x.cents is not null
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
