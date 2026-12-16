-- Einmalig im SQL Editor für ein bereits eingerichtetes Forum ausführen.
begin;

do $$
begin
  if exists (
    select 1 from public.forum_profiles
    group by lower(btrim(display_name))
    having count(*) > 1
  ) then
    raise exception 'Doppelte Nicknames gefunden. Bitte ändere die betroffenen Nicknames, bevor du dieses Skript erneut ausführst.';
  end if;
end;
$$;

create unique index if not exists forum_profiles_display_name_ci_unique
  on public.forum_profiles (lower(btrim(display_name)));

create or replace function public.forum_nickname_available(target_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select target_name is not null
    and char_length(btrim(target_name)) between 1 and 40
    and not exists (
      select 1 from public.forum_profiles
      where lower(btrim(display_name)) = lower(btrim(target_name))
    );
$$;
revoke all on function public.forum_nickname_available(text) from public;
grant execute on function public.forum_nickname_available(text) to anon, authenticated;

create or replace function public.create_forum_profile_for_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare requested_name text := nullif(btrim(new.raw_user_meta_data->>'display_name'), '');
begin
  if requested_name is not null then
    insert into public.forum_profiles (user_id, display_name)
      values (new.id, requested_name);
  end if;
  return new;
end;
$$;
revoke all on function public.create_forum_profile_for_auth_user() from public, anon, authenticated;
drop trigger if exists create_forum_profile_after_signup on auth.users;
create trigger create_forum_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_forum_profile_for_auth_user();

commit;
