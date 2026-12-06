-- Sprint 1: accounts and profiles

create type public.user_role as enum ('editor', 'hirer', 'admin');

-- profiles: one row per auth user, created by trigger on sign-up
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text,
  avatar_url text,
  role public.user_role,          -- null until the user picks a role in onboarding
  country text,
  created_at timestamptz not null default now()
);

-- editor_profiles: public storefront for editors
create table public.editor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  handle text not null unique
    check (handle = lower(handle) and handle ~ '^[a-z0-9_]{3,30}$'),
  headline text check (char_length(headline) <= 120),
  bio text check (char_length(bio) <= 2000),
  niches text[] not null default '{}',
  styles text[] not null default '{}',
  tools text[] not null default '{}',
  languages text[] not null default '{}',
  rate_min_cents integer check (rate_min_cents is null or rate_min_cents >= 0),
  turnaround_days integer check (turnaround_days is null or turnaround_days between 1 and 90),
  availability text,
  plan text not null default 'free',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- events: append-only analytics log
create table public.events (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  type text not null,
  target_id text,
  created_at timestamptz not null default now()
);
create index events_type_created_at_idx on public.events (type, created_at desc);

-- keep updated_at fresh
create function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger editor_profiles_set_updated_at
  before update on public.editor_profiles
  for each row execute function public.set_updated_at();

-- create a profiles row whenever someone signs up
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Row-level security
alter table public.profiles enable row level security;
alter table public.editor_profiles enable row level security;
alter table public.events enable row level security;

-- profiles: anyone can read (public profile pages show name/avatar); users edit only their own.
-- Role 'admin' cannot be self-assigned (enforced below).
create policy "profiles are readable by everyone"
  on public.profiles for select using (true);
create policy "users insert their own profile"
  on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and (role is distinct from 'admin'));
create policy "users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and (role is distinct from 'admin'));

-- email is private: hide it from anon/authenticated reads at the column level
revoke select on public.profiles from anon, authenticated;
grant select (id, name, avatar_url, role, country, created_at) on public.profiles to anon, authenticated;

-- editor_profiles: public read, owner-only writes
create policy "editor profiles are readable by everyone"
  on public.editor_profiles for select using (true);
create policy "editors insert their own editor profile"
  on public.editor_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "editors update their own editor profile"
  on public.editor_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- plan is set by billing (service role), never by the user through the API
create function public.protect_editor_plan() returns trigger
language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.plan := case when tg_op = 'INSERT' then 'free' else old.plan end;
  end if;
  return new;
end;
$$;

create trigger editor_profiles_protect_plan
  before insert or update on public.editor_profiles
  for each row execute function public.protect_editor_plan();

-- events: authenticated users can insert their own events only; nobody reads via the API
create policy "users insert their own events"
  on public.events for insert to authenticated
  with check (user_id is null or user_id = (select auth.uid()));

-- Users can't change their role once chosen, or rewrite their email, through the API.
create function public.protect_profile_fields() returns trigger
language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.email := old.email;
    if old.role is not null and new.role is distinct from old.role then
      raise exception 'role cannot be changed once set' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();
