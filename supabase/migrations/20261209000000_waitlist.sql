-- Waitlist for the landing page (ritmo-hero.vercel.app) while the app isn't public.
-- Visitors sign up through join_waitlist(); the table itself is closed to anonymous users.
-- Only admins can read it (from the app); the owner can see it in the Supabase table editor.
create table public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text not null unique
    check (char_length(email) between 3 and 320 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('hirer', 'creative')),
  discipline text check (discipline is null or char_length(discipline) <= 60),
  country text check (country is null or char_length(country) <= 60),
  source text check (source is null or char_length(source) <= 200),
  created_at timestamptz not null default now()
);

create index waitlist_created_at_idx on public.waitlist (created_at desc);

alter table public.waitlist enable row level security;

create policy "Admins read the waitlist"
  on public.waitlist for select to authenticated
  using (public.is_admin());

revoke all on public.waitlist from anon, authenticated;
grant select on public.waitlist to authenticated;

-- Returns 'ok', 'already' (email was on the list), 'invalid_email', 'invalid_role' or 'busy' (rate limit).
create function public.join_waitlist(
  p_email text,
  p_role text,
  p_discipline text default null,
  p_country text default null,
  p_source text default null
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

  insert into public.waitlist (email, role, discipline, country, source)
  values (
    e,
    p_role,
    nullif(left(trim(p_discipline), 60), ''),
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

revoke all on function public.join_waitlist(text, text, text, text, text) from public;
grant execute on function public.join_waitlist(text, text, text, text, text) to anon, authenticated;
