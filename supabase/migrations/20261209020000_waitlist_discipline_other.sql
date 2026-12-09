-- Creatives who pick "Other" on the waitlist can describe what they make.
alter table public.waitlist
  add column discipline_other text check (discipline_other is null or char_length(discipline_other) <= 80);

drop function public.join_waitlist(text, text, text, text, text);

-- Returns 'ok', 'already' (email was on the list), 'invalid_email', 'invalid_role' or 'busy' (rate limit).
create function public.join_waitlist(
  p_email text,
  p_role text,
  p_discipline text default null,
  p_country text default null,
  p_source text default null,
  p_discipline_other text default null
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
begin
  if char_length(e) > 320 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return 'invalid_email';
  end if;
  if p_role is null or p_role not in ('hirer', 'creative') then
    return 'invalid_role';
  end if;
  -- Basic flood guard: no more than 30 new sign-ups a minute across the whole site.
  if (select count(*) from public.waitlist where created_at > now() - interval '1 minute') >= 30 then
    return 'busy';
  end if;

  insert into public.waitlist (email, role, discipline, discipline_other, country, source)
  values (
    e,
    p_role,
    nullif(left(trim(p_discipline), 60), ''),
    nullif(left(trim(p_discipline_other), 80), ''),
    nullif(left(trim(p_country), 60), ''),
    nullif(left(trim(p_source), 200), '')
  )
  on conflict (email) do nothing;

  if not found then
    return 'already';
  end if;
  return 'ok';
end;
$$;

revoke all on function public.join_waitlist(text, text, text, text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text, text, text, text) to anon, authenticated;
