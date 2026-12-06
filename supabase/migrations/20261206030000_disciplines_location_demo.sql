-- Sprint 3: creative disciplines, worldwide location, hirer company, demo flag

------------------------------------------------------------------------------
-- Disciplines (lookup table so new ones can be added without a migration of types)
------------------------------------------------------------------------------
create table public.disciplines (
  slug text primary key check (slug ~ '^[a-z0-9_]{2,40}$'),
  label text not null,
  sort integer not null default 100
);
alter table public.disciplines enable row level security;
create policy "disciplines are readable by everyone" on public.disciplines for select using (true);

insert into public.disciplines (slug, label, sort) values
  ('video_editor', 'Video editor', 10),
  ('motion_designer', 'Motion designer / Animator', 20),
  ('illustrator', 'Illustrator', 30),
  ('3d_artist', '3D artist', 40),
  ('blender_artist', 'Blender artist', 50);

alter table public.editor_profiles
  add column primary_discipline text not null default 'video_editor' references public.disciplines (slug),
  add column secondary_disciplines text[] not null default '{}';

create function public.check_secondary_disciplines() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.secondary_disciplines := array(
    select distinct d from unnest(new.secondary_disciplines) d where d <> new.primary_discipline
  );
  if exists (
    select 1 from unnest(new.secondary_disciplines) d
    where not exists (select 1 from public.disciplines x where x.slug = d)
  ) then
    raise exception 'Unknown discipline in secondary_disciplines';
  end if;
  if cardinality(new.secondary_disciplines) > 4 then
    raise exception 'Pick at most 4 secondary disciplines';
  end if;
  return new;
end;
$$;
create trigger editor_profiles_check_disciplines
  before insert or update on public.editor_profiles
  for each row execute function public.check_secondary_disciplines();
create index editor_profiles_primary_discipline_idx on public.editor_profiles (primary_discipline);

-- each reel can say which discipline it shows (defaults to the creator's primary)
alter table public.reels add column discipline text references public.disciplines (slug);
create function public.default_reel_discipline() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.discipline is null then
    select primary_discipline into new.discipline from public.editor_profiles where user_id = new.editor_id;
  end if;
  return new;
end;
$$;
create trigger reels_default_discipline
  before insert on public.reels
  for each row execute function public.default_reel_discipline();
update public.reels r set discipline = e.primary_discipline
  from public.editor_profiles e where e.user_id = r.editor_id and r.discipline is null;
create index reels_discipline_idx on public.reels (discipline) where status = 'live';

-- what kind of creator a hirer is asking for
alter table public.hire_requests add column discipline text references public.disciplines (slug);

------------------------------------------------------------------------------
-- Location (worldwide) and hirer company on profiles
------------------------------------------------------------------------------
-- country was free text; it is now an ISO 3166-1 alpha-2 code (e.g. 'NG')
update public.profiles set country = null where country is not null and country !~ '^[A-Z]{2}$';
alter table public.profiles
  add constraint profiles_country_iso check (country is null or country ~ '^[A-Z]{2}$'),
  add column city text check (char_length(city) <= 80),
  add column timezone text check (char_length(timezone) <= 64),   -- IANA name, e.g. 'Africa/Lagos'
  add column company text check (char_length(company) <= 80),
  add column is_demo boolean not null default false;
create index profiles_country_idx on public.profiles (country);

-- new public columns (email stays private)
grant select (city, timezone, company, is_demo) on public.profiles to anon, authenticated;

-- users can't mark themselves as demo accounts (or un-mark seeded ones)
create or replace function public.protect_profile_fields() returns trigger
language plpgsql as $$
begin
  if current_user in ('anon', 'authenticated') then
    new.email := old.email;
    new.is_demo := old.is_demo;
    if old.role is not null and new.role is distinct from old.role then
      raise exception 'role cannot be changed once set' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
