-- Waitlist invite links: every sign-up gets a short referral code; a friend who joins through
-- https://ritmo-hero.vercel.app/?ref=CODE is recorded with referred_by. Each friend is worth
-- +25 knots to the person who invited them (see waitlist_knots). Self-referral is impossible
-- (the friend's email must be new), and repeat sign-ups never count twice.

create function public.waitlist_new_code() returns text
language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I/L
  code text; b bytea;
begin
  loop
    b := extensions.gen_random_bytes(7); code := '';
    for i in 0..6 loop code := code || substr(alphabet, 1 + (get_byte(b, i) % length(alphabet)), 1); end loop;
    exit when not exists (select 1 from public.waitlist w where w.referral_code = code);
  end loop;
  return code;
end $$;

alter table public.waitlist
  add column referral_code text unique default public.waitlist_new_code(),
  add column referred_by uuid references public.waitlist (id) on delete set null;
update public.waitlist set referral_code = public.waitlist_new_code() where referral_code is null;
alter table public.waitlist alter column referral_code set not null;
create index waitlist_referred_by_idx on public.waitlist (referred_by);

-- Knots per sign-up: 100 founding knots + 25 for each friend who joined with their link.
create view public.waitlist_knots with (security_invoker = true) as
  select w.id, w.email, w.role, w.referral_code, w.founding_knots,
         count(f.id)::int as friends_joined,
         w.founding_knots + 25 * count(f.id)::int as total_knots,
         w.created_at
  from public.waitlist w left join public.waitlist f on f.referred_by = w.id
  group by w.id;

-- Sign-up returning the new person's invite code. Result: 'ok', 'already', 'invalid_email', 'invalid_role' or 'busy'.
create function public.join_waitlist_v2(
  p_email text,
  p_role text,
  p_discipline text default null,
  p_country text default null,
  p_source text default null,
  p_discipline_other text default null,
  p_ref text default null
) returns json
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  inviter uuid; new_code text;
begin
  if char_length(e) > 320 or e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    return json_build_object('result', 'invalid_email');
  end if;
  if p_role is null or p_role not in ('hirer', 'creative') then
    return json_build_object('result', 'invalid_role');
  end if;
  if (select count(*) from public.waitlist where created_at > now() - interval '1 minute') >= 30 then
    return json_build_object('result', 'busy');
  end if;

  if p_ref is not null and char_length(p_ref) <= 16 then
    select id into inviter from public.waitlist where referral_code = upper(trim(p_ref)) and email <> e;
  end if;

  insert into public.waitlist (email, role, discipline, discipline_other, country, source, referred_by)
  values (
    e, p_role,
    nullif(left(trim(p_discipline), 60), ''),
    nullif(left(trim(p_discipline_other), 80), ''),
    nullif(left(trim(p_country), 60), ''),
    nullif(left(trim(p_source), 200), ''),
    inviter
  )
  on conflict (email) do nothing
  returning referral_code into new_code;

  if new_code is null then
    return json_build_object('result', 'already');
  end if;
  return json_build_object('result', 'ok', 'code', new_code);
end $$;

revoke all on function public.join_waitlist_v2(text, text, text, text, text, text, text) from public;
grant execute on function public.join_waitlist_v2(text, text, text, text, text, text, text) to anon, authenticated;

-- Keep the original function (used by the live page) working, now as a thin wrapper.
create or replace function public.join_waitlist(
  p_email text,
  p_role text,
  p_discipline text default null,
  p_country text default null,
  p_source text default null,
  p_discipline_other text default null
) returns text
language sql security definer set search_path = public as $$
  select public.join_waitlist_v2(p_email, p_role, p_discipline, p_country, p_source, p_discipline_other, null) ->> 'result';
$$;

revoke all on function public.waitlist_new_code() from public, anon, authenticated;
revoke all on public.waitlist_knots from anon;
