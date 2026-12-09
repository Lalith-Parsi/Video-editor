-- Lets the landing page check a referral code someone typed by hand before signing them up.
-- Only answers yes/no; it reveals nothing about who owns the code.
create function public.waitlist_code_exists(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.waitlist where referral_code = upper(trim(coalesce(p_code, ''))));
$$;
revoke all on function public.waitlist_code_exists(text) from public;
grant execute on function public.waitlist_code_exists(text) to anon, authenticated;
