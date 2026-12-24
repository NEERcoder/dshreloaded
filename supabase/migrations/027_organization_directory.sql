-- Requires 001 and 017. Directory entries are private to administrators.
-- Each published listing exposes only its own name and logo snapshot.
create table if not exists public.organization_directory (
  name text not null check (btrim(name) <> ''),
  name_key text generated always as (lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g')))) stored primary key,
  logo_url text check (logo_url is null or logo_url ~ '^https://[^[:space:]]+$')
);

alter table public.organization_directory enable row level security;
revoke all on public.organization_directory from public, anon, authenticated;
grant select, insert, update on public.organization_directory to authenticated;
drop policy if exists "Admin directory access" on public.organization_directory;
create policy "Admin directory access" on public.organization_directory
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

alter table public.opportunities add column if not exists organization_logo_url text
  check (organization_logo_url is null or organization_logo_url ~ '^https://[^[:space:]]+$');
alter table public.events add column if not exists organization_logo_url text
  check (organization_logo_url is null or organization_logo_url ~ '^https://[^[:space:]]+$');

-- Backfill names without rewriting existing listings or their updated_at timestamps.
insert into public.organization_directory (name, logo_url)
select btrim(regexp_replace(org, '[[:space:]]+', ' ', 'g')), logo
from (
  select organization as org, organization_logo_url as logo, created_at from public.opportunities
  union all
  select organizer, organization_logo_url, created_at from public.events
) as sources
where org ~ '[^[:space:]]'
order by logo nulls last, created_at desc
on conflict (name_key) do nothing;

-- Same transaction as the listing, including admin edits made outside the UI.
-- An edit to an older snapshot must not overwrite a newer directory logo.
create or replace function public.remember_listing_organization()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  org text;
  logo text := new.organization_logo_url;
begin
  if tg_table_name = 'events' then
    org := new.organizer;
  else
    org := new.organization;
  end if;
  org := btrim(regexp_replace(org, '[[:space:]]+', ' ', 'g'));
  if org is null or org = '' then
    raise exception 'Enter an organization name';
  end if;
  if tg_op = 'UPDATE' and old.organization_logo_url is not distinct from logo then
    if tg_table_name = 'events' then
      if old.organizer = new.organizer then return new; end if;
    else
      if old.organization = new.organization then return new; end if;
    end if;
    logo := null;
  end if;

  insert into public.organization_directory as directory (name, logo_url)
    values (org, logo)
  on conflict (name_key) do update
    set logo_url = coalesce(excluded.logo_url, directory.logo_url)
  returning name, logo_url into org, new.organization_logo_url;
  if tg_table_name = 'events' then
    new.organizer := org;
  else
    new.organization := org;
  end if;
  return new;
end;
$$;
revoke execute on function public.remember_listing_organization() from public, anon, authenticated;

drop trigger if exists remember_organization on public.events;
create trigger remember_organization before insert or update of organizer, organization_logo_url
  on public.events for each row execute function public.remember_listing_organization();
drop trigger if exists remember_organization on public.opportunities;
create trigger remember_organization before insert or update of organization, organization_logo_url
  on public.opportunities for each row execute function public.remember_listing_organization();
