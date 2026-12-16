-- Einmalige Ergänzung für das bestehende Forum und die privaten Chats.
begin;

alter table public.forum_profiles add column bio text not null default '' check (char_length(bio) <= 500);

create function public.profile_friends(target_user uuid)
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.display_name
  from public.chat_friendships f
  join public.forum_profiles p on p.user_id = case when f.user_low = target_user then f.user_high else f.user_low end
  where auth.uid() is not null and target_user in (f.user_low, f.user_high) and f.state = 'accepted'
  order by p.display_name, p.user_id;
$$;
revoke all on function public.profile_friends(uuid) from public, anon;
grant execute on function public.profile_friends(uuid) to authenticated;

create table public.group_chats (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  owner_id uuid not null references public.forum_profiles(user_id),
  created_at timestamptz not null default now()
);
create table public.group_chat_members (
  group_id uuid not null references public.group_chats(id) on delete cascade,
  user_id uuid not null references public.forum_profiles(user_id) on delete cascade,
  status text not null check (status in ('pending', 'accepted', 'left', 'declined')),
  primary key (group_id, user_id)
);
create table public.group_chat_messages (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.group_chats(id) on delete cascade,
  sender uuid not null references public.forum_profiles(user_id),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index group_chat_messages_order on public.group_chat_messages (group_id, id desc);
alter table public.group_chats enable row level security;
alter table public.group_chat_members enable row level security;
alter table public.group_chat_messages enable row level security;
revoke all on public.group_chats, public.group_chat_members, public.group_chat_messages from public, anon, authenticated;

create function public.group_is_member(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.group_chat_members
    where group_id = target and user_id = auth.uid() and status = 'accepted');
$$;
grant select on public.group_chat_messages to authenticated;
create policy "Accepted group members read messages" on public.group_chat_messages
  for select to authenticated using (public.group_is_member(group_id));

create function public.group_create(group_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare created uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.forum_profiles where user_id = auth.uid()) then
    raise exception 'Forum-Anmeldung erforderlich';
  end if;
  insert into public.group_chats(name, owner_id) values (btrim(group_name), auth.uid()) returning id into created;
  insert into public.group_chat_members(group_id,user_id,status) values (created,auth.uid(),'accepted');
  return created;
end;
$$;

create function public.group_list()
returns table (group_id uuid, group_name text, owner_id uuid, member_status text)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name, g.owner_id, m.status
  from public.group_chats g join public.group_chat_members m on m.group_id = g.id
  where m.user_id = auth.uid() and m.status in ('pending','accepted')
  order by g.created_at desc;
$$;

create function public.group_invite(target_group uuid, friend_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or friend_id is null or friend_id = me then raise exception 'Ungültige Einladung'; end if;
  perform 1 from public.group_chats where id = target_group and owner_id = me for update;
  if not found or not public.group_is_member(target_group) then raise exception 'Nur die Gruppenleitung darf einladen'; end if;
  perform public.chat_lock_pair(me, friend_id);
  if not public.chat_can_read(least(me,friend_id),greatest(me,friend_id)) then
    raise exception 'Nur bestätigte Freunde können eingeladen werden';
  end if;
  insert into public.group_chat_members(group_id,user_id,status) values (target_group,friend_id,'pending')
    on conflict (group_id,user_id) do update set status = 'pending'
    where public.group_chat_members.status in ('left','declined');
  if not found then raise exception 'Person ist bereits Mitglied oder eingeladen'; end if;
end;
$$;

create function public.group_respond(target_group uuid, accept_invitation boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or accept_invitation is null then raise exception 'Ungültige Einladung'; end if;
  update public.group_chat_members set status = case when accept_invitation then 'accepted' else 'declined' end
    where group_id = target_group and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Einladung nicht mehr verfügbar'; end if;
end;
$$;

create function public.group_members(target_group uuid)
returns table (user_id uuid, display_name text, status text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.group_is_member(target_group) then raise exception 'Gruppe nicht verfügbar'; end if;
  return query select p.user_id, p.display_name, m.status from public.group_chat_members m
    join public.forum_profiles p on p.user_id = m.user_id
    where m.group_id = target_group and m.status in ('accepted','pending');
end;
$$;

create function public.group_leave(target_group uuid, new_owner uuid default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); current_owner uuid;
begin
  select owner_id into current_owner from public.group_chats where id = target_group for update;
  if current_owner is null or not public.group_is_member(target_group) then raise exception 'Gruppe nicht verfügbar'; end if;
  if current_owner = me then
    if new_owner is null or new_owner = me or not exists (
      select 1 from public.group_chat_members where group_id = target_group and user_id = new_owner and status = 'accepted'
    ) then raise exception 'Bitte wähle ein anderes bestätigtes Gruppenmitglied als neue Leitung'; end if;
    update public.group_chats set owner_id = new_owner where id = target_group;
  end if;
  update public.group_chat_members set status = 'left' where group_id = target_group and user_id = me;
end;
$$;

create function public.group_send(target_group uuid, message_body text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.group_chats where id = target_group for update;
  if not found or not public.group_is_member(target_group) then raise exception 'Gruppe nicht verfügbar'; end if;
  insert into public.group_chat_messages(group_id,sender,body) values (target_group,auth.uid(),message_body);
end;
$$;

revoke all on function public.group_is_member(uuid), public.group_create(text), public.group_list(),
  public.group_invite(uuid,uuid), public.group_respond(uuid,boolean), public.group_members(uuid),
  public.group_leave(uuid,uuid), public.group_send(uuid,text) from public, anon;
grant execute on function public.group_is_member(uuid), public.group_create(text), public.group_list(),
  public.group_invite(uuid,uuid), public.group_respond(uuid,boolean), public.group_members(uuid),
  public.group_leave(uuid,uuid), public.group_send(uuid,text) to authenticated;
commit;
