-- Nur in einer leeren, isolierten PostgreSQL-Testdatenbank ausführen.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;
\i /repo/forum-setup.sql
\i /repo/private-chat-setup.sql

create table public.group_chats (id uuid primary key, owner_id uuid, name text);
create table public.group_chat_members (
  group_id uuid, user_id uuid, status text, primary key (group_id,user_id)
);
create function public.group_is_member(target uuid) returns boolean language sql stable security definer as $$
  select exists (select 1 from public.group_chat_members
    where group_id = target and user_id = auth.uid() and status = 'accepted')
$$;
create table public.group_chat_messages (id bigint generated always as identity primary key, group_id uuid, sender uuid);
\i /repo/admin-chat-setup.sql
\i /repo/inbox-setup.sql

insert into auth.users (id) values
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003');
insert into public.forum_profiles (user_id,display_name) values
 ('00000000-0000-0000-0000-000000000001','Mitglied'),
 ('00000000-0000-0000-0000-000000000002','Admin'),
 ('00000000-0000-0000-0000-000000000003','Andere Person');
insert into public.forum_admins values ('00000000-0000-0000-0000-000000000002');
insert into public.group_chats values ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','Testgruppe');
insert into public.group_chat_members values ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000001','accepted');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare admin uuid := '00000000-0000-0000-0000-000000000002';
  stranger uuid := '00000000-0000-0000-0000-000000000003';
  rejected boolean := false;
begin
  begin perform public.chat_open_admin(stranger); exception when raise_exception then rejected := true; end;
  if not rejected then raise exception 'A non-admin was accepted as an admin'; end if;
  perform public.chat_open_admin(admin);
  if (select state from public.chat_contacts() where other_id = admin) <> 'admin' then raise exception 'Admin chat missing'; end if;
  perform public.chat_send(admin,'Hallo',null);
  if (select count(*) from public.chat_messages) <> 1 then raise exception 'Admin message unavailable'; end if;
  perform set_config('request.jwt.claim.sub',stranger::text,false);
  if (select count(*) from public.chat_messages) <> 0 then raise exception 'Another user can read the admin chat'; end if;
  if exists (select 1 from public.forum_inbox()) then raise exception 'Another user can see the admin notification'; end if;
  rejected := false;
  begin perform public.forum_inbox_dismiss(1); exception when raise_exception then rejected := true; end;
  if not rejected then raise exception 'Another user can dismiss the admin notification'; end if;
  perform set_config('request.jwt.claim.sub',admin::text,false);
  if not exists (select 1 from public.forum_inbox() where kind = 'private') then
    raise exception 'Admin did not receive notification';
  end if;
  perform public.forum_inbox_dismiss((select id from public.forum_inbox() limit 1));
  if exists (select 1 from public.forum_inbox()) then raise exception 'Notification was not removed'; end if;
  perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
  rejected := false;
  begin perform public.group_invite('00000000-0000-0000-0000-000000000004',admin);
    exception when raise_exception then rejected := true; end;
  if not rejected then raise exception 'Admin contact treated as a friend'; end if;
  perform public.chat_block(admin,true);
  rejected := false;
  begin perform public.chat_send(admin,'Blockiert',null); exception when raise_exception then rejected := true; end;
  if not rejected or (select count(*) from public.chat_messages) <> 0 then raise exception 'Blocked chat remains accessible'; end if;
end;
$$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.chat_my_code() as member_code \gset
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
select public.chat_request(:'member_code');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
begin
  if not exists (select 1 from public.forum_inbox() where kind = 'request'
      and actor_id = '00000000-0000-0000-0000-000000000003') then
    raise exception 'Friend request notification missing';
  end if;
end;
$$;
reset role;
insert into public.group_chat_messages(group_id,sender)
  values ('00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000003');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
begin
  if not exists (select 1 from public.forum_inbox() where kind = 'group' and group_name = 'Testgruppe') then
    raise exception 'Group notification missing';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
begin
  if exists (select 1 from public.forum_inbox() where kind = 'group') then
    raise exception 'Non-member received a group notification';
  end if;
end;
$$;
reset role;
update public.group_chat_members set status = 'left'
  where group_id = '00000000-0000-0000-0000-000000000004'
    and user_id = '00000000-0000-0000-0000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
begin
  if exists (select 1 from public.forum_inbox() where kind = 'group') then
    raise exception 'Former member can still see group notifications';
  end if;
end;
$$;
