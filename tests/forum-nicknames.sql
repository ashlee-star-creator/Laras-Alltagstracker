-- Nur nach forum-setup.sql in einer isolierten Supabase-kompatiblen Testdatenbank ausführen.
begin;

insert into auth.users (id, raw_user_meta_data)
values (
  '00000000-0000-0000-0000-000000000091',
  '{"display_name":"Unique Nickname"}'
);

do $$
declare duplicate_rejected boolean := false;
begin
  if not exists (
    select 1 from public.forum_profiles
    where user_id = '00000000-0000-0000-0000-000000000091'
      and display_name = 'Unique Nickname'
  ) then
    raise exception 'Signup did not create a profile linked to its auth user';
  end if;

  begin
    insert into auth.users (id, raw_user_meta_data)
    values (
      '00000000-0000-0000-0000-000000000092',
      '{"display_name":" unique nickname "}'
    );
  exception when unique_violation then
    duplicate_rejected := true;
  end;
  if not duplicate_rejected then
    raise exception 'Case-insensitive duplicate nickname was accepted';
  end if;
end;
$$;

set local role anon;
do $$
begin
  if public.forum_nickname_available('Unique Nickname')
    or not public.forum_nickname_available('A Different Nickname') then
    raise exception 'Nickname availability check returned an incorrect result';
  end if;
end;
$$;

rollback;
