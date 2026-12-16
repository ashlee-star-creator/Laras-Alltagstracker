-- Nach private-chat-setup.sql, group-chat-setup.sql und media-setup.sql ausführen.
begin;

create function public.chat_admins()
returns table (user_id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.display_name
  from public.forum_admins a join public.forum_profiles p on p.user_id = a.user_id
  where auth.uid() is not null and p.user_id <> auth.uid()
  order by p.display_name;
$$;

create function public.chat_open_admin(admin_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or admin_id is null or me = admin_id
    or not exists (select 1 from public.forum_profiles where user_id = me)
    or not exists (select 1 from public.forum_admins where user_id = admin_id)
    or not exists (select 1 from public.forum_profiles where user_id = admin_id)
  then raise exception 'Admin-Chat nicht verfügbar'; end if;
  perform public.chat_lock_pair(me, admin_id);
  if exists (select 1 from public.chat_blocks
    where (blocker = me and blocked = admin_id) or (blocker = admin_id and blocked = me))
  then raise exception 'Admin-Chat nicht verfügbar'; end if;
  insert into public.chat_friendships(user_low,user_high,requester,state)
    values (least(me,admin_id),greatest(me,admin_id),me,'removed')
    on conflict (user_low,user_high) do nothing;
end;
$$;

create or replace function public.chat_can_read(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() in (a,b)
    and exists (select 1 from public.chat_friendships f
      where f.user_low = a and f.user_high = b
        and (f.state = 'accepted' or exists (
          select 1 from public.forum_admins adm where adm.user_id in (a,b)
        )))
    and not exists (select 1 from public.chat_blocks x
      where (x.blocker = a and x.blocked = b) or (x.blocker = b and x.blocked = a));
$$;

create or replace function public.chat_contacts()
returns table (other_id uuid, display_name text, state text, incoming boolean, blocked_by_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.display_name,
    case when f.state <> 'accepted' and exists (
      select 1 from public.forum_admins adm where adm.user_id in (f.user_low,f.user_high)
    ) and not exists (
      select 1 from public.chat_blocks b
      where (b.blocker = f.user_low and b.blocked = f.user_high)
         or (b.blocker = f.user_high and b.blocked = f.user_low)
    ) then case when f.state = 'pending' then 'admin_pending' else 'admin' end else f.state end,
    f.requester <> auth.uid(),
    exists (select 1 from public.chat_blocks b where b.blocker = auth.uid() and b.blocked = p.user_id)
  from public.chat_friendships f
  join public.forum_profiles p on p.user_id = case when f.user_low = auth.uid() then f.user_high else f.user_low end
  where auth.uid() in (f.user_low, f.user_high)
    and (f.state in ('pending','accepted')
      or exists (select 1 from public.chat_blocks b where b.blocker = auth.uid() and b.blocked = p.user_id)
      or (exists (select 1 from public.forum_admins adm where adm.user_id in (f.user_low,f.user_high))
        and not exists (select 1 from public.chat_blocks b
          where (b.blocker = f.user_low and b.blocked = f.user_high)
             or (b.blocker = f.user_high and b.blocked = f.user_low))));
$$;

-- Admin-Chat-Zugriff ist keine Freundschaft und berechtigt nicht zu Gruppeneinladungen.
create or replace function public.group_invite(target_group uuid, friend_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or friend_id is null or friend_id = me then raise exception 'Ungültige Einladung'; end if;
  perform 1 from public.group_chats where id = target_group and owner_id = me for update;
  if not found or not public.group_is_member(target_group) then raise exception 'Nur die Gruppenleitung darf einladen'; end if;
  perform public.chat_lock_pair(me, friend_id);
  if not exists (
    select 1 from public.chat_friendships
    where user_low = least(me,friend_id) and user_high = greatest(me,friend_id) and state = 'accepted'
  ) or not public.chat_can_read(least(me,friend_id),greatest(me,friend_id)) then
    raise exception 'Nur bestätigte Freunde können eingeladen werden';
  end if;
  insert into public.group_chat_members(group_id,user_id,status) values (target_group,friend_id,'pending')
    on conflict (group_id,user_id) do update set status = 'pending'
    where public.group_chat_members.status in ('left','declined');
  if not found then raise exception 'Person ist bereits Mitglied oder eingeladen'; end if;
end;
$$;

revoke all on function public.chat_admins(), public.chat_open_admin(uuid) from public, anon;
grant execute on function public.chat_admins(), public.chat_open_admin(uuid) to authenticated;
commit;
