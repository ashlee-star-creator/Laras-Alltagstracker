-- Einmalig im SQL Editor des bestehenden Supabase-Projekts ausführen.
-- Private Nachrichten liegen auf dem Server und sind nicht Ende-zu-Ende verschlüsselt.
begin;

create table public.chat_codes (
  user_id uuid primary key references public.forum_profiles(user_id) on delete cascade,
  code uuid not null unique default gen_random_uuid()
);
create table public.chat_friendships (
  user_low uuid not null references public.forum_profiles(user_id) on delete cascade,
  user_high uuid not null references public.forum_profiles(user_id) on delete cascade,
  requester uuid not null references public.forum_profiles(user_id) on delete cascade,
  state text not null check (state in ('pending', 'accepted', 'removed')),
  primary key (user_low, user_high),
  check (user_low < user_high and requester in (user_low, user_high))
);
create table public.chat_blocks (
  blocker uuid not null references public.forum_profiles(user_id) on delete cascade,
  blocked uuid not null references public.forum_profiles(user_id) on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create table public.chat_messages (
  id bigint generated always as identity primary key,
  user_low uuid not null,
  user_high uuid not null,
  sender uuid not null references public.forum_profiles(user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  attachment jsonb,
  has_attachment boolean generated always as (attachment is not null) stored,
  created_at timestamptz not null default now(),
  foreign key (user_low, user_high) references public.chat_friendships(user_low, user_high) on delete cascade,
  check (sender in (user_low, user_high)),
  check (attachment is null or octet_length(attachment::text) <= 1500000)
);
create index chat_messages_pair_order on public.chat_messages (user_low, user_high, id desc);

alter table public.chat_codes enable row level security;
alter table public.chat_friendships enable row level security;
alter table public.chat_blocks enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_codes, public.chat_friendships, public.chat_blocks, public.chat_messages from public, anon, authenticated;

-- Internal helpers are callable only from the security-definer functions below.
create function public.chat_lock_pair(a uuid, b uuid) returns void
language sql security definer set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended(least(a,b)::text || greatest(a,b)::text, 0)); $$;

create function public.chat_my_code() returns uuid
language plpgsql security definer set search_path = ''
as $$
declare result uuid;
begin
  if auth.uid() is null or not exists (select 1 from public.forum_profiles where user_id = auth.uid()) then
    raise exception 'Forum-Anmeldung erforderlich';
  end if;
  insert into public.chat_codes(user_id) values (auth.uid())
    on conflict (user_id) do update set user_id = excluded.user_id returning code into result;
  return result;
end;
$$;

create function public.chat_request(friend_code uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); other_id uuid; previous public.chat_friendships%rowtype;
begin
  select user_id into other_id from public.chat_codes where code = friend_code;
  if me is null or other_id is null or other_id = me or not exists (select 1 from public.forum_profiles where user_id = me) then
    raise exception 'Freundschaftscode ungültig oder nicht verfügbar';
  end if;
  perform public.chat_lock_pair(me, other_id);
  if exists (select 1 from public.chat_blocks where (blocker = me and blocked = other_id) or (blocker = other_id and blocked = me)) then
    raise exception 'Freundschaftscode ungültig oder nicht verfügbar';
  end if;
  select * into previous from public.chat_friendships where user_low = least(me, other_id) and user_high = greatest(me, other_id);
  if found and previous.state <> 'removed' then
    raise exception 'Eine Anfrage oder Freundschaft besteht bereits';
  end if;
  insert into public.chat_friendships(user_low, user_high, requester, state)
    values (least(me,other_id), greatest(me,other_id), me, 'pending')
    on conflict (user_low,user_high) do update set requester = me, state = 'pending';
end;
$$;

create function public.chat_respond(other_id uuid, accept_request boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or other_id is null or accept_request is null then raise exception 'Ungültige Anfrage'; end if;
  perform public.chat_lock_pair(me, other_id);
  update public.chat_friendships set state = case when accept_request then 'accepted' else 'removed' end
    where user_low = least(me,other_id) and user_high = greatest(me,other_id)
      and state = 'pending' and requester = other_id
      and not exists (select 1 from public.chat_blocks where (blocker = me and blocked = other_id) or (blocker = other_id and blocked = me));
  if not found then raise exception 'Anfrage nicht mehr verfügbar'; end if;
end;
$$;

create function public.chat_remove(other_id uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or other_id is null then raise exception 'Ungültige Freundschaft'; end if;
  perform public.chat_lock_pair(me, other_id);
  update public.chat_friendships set state = 'removed'
    where user_low = least(me,other_id) and user_high = greatest(me,other_id) and state in ('pending', 'accepted');
  if not found then raise exception 'Freundschaft oder Anfrage nicht mehr verfügbar'; end if;
end;
$$;

create function public.chat_block(other_id uuid, blocked_state boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or other_id is null or me = other_id or blocked_state is null
    or not exists (select 1 from public.chat_friendships where user_low = least(me,other_id) and user_high = greatest(me,other_id)) then
    raise exception 'Person nicht verfügbar';
  end if;
  perform public.chat_lock_pair(me, other_id);
  if blocked_state then
    insert into public.chat_blocks values (me, other_id) on conflict do nothing;
    update public.chat_friendships set state = 'removed' where user_low = least(me,other_id) and user_high = greatest(me,other_id);
  else
    delete from public.chat_blocks where blocker = me and blocked = other_id;
  end if;
end;
$$;

create function public.chat_contacts()
returns table (other_id uuid, display_name text, state text, incoming boolean, blocked_by_me boolean)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.display_name, f.state, f.requester <> auth.uid(),
    exists (select 1 from public.chat_blocks b where b.blocker = auth.uid() and b.blocked = p.user_id)
  from public.chat_friendships f
  join public.forum_profiles p on p.user_id = case when f.user_low = auth.uid() then f.user_high else f.user_low end
  where auth.uid() in (f.user_low, f.user_high)
    and (f.state in ('pending','accepted') or exists (select 1 from public.chat_blocks b where b.blocker = auth.uid() and b.blocked = p.user_id));
$$;

create function public.chat_can_read(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() in (a,b)
    and exists (select 1 from public.chat_friendships f where f.user_low = a and f.user_high = b and f.state = 'accepted')
    and not exists (select 1 from public.chat_blocks x where (x.blocker = a and x.blocked = b) or (x.blocker = b and x.blocked = a));
$$;
grant select on public.chat_messages to authenticated;
create policy "Only active friends read private messages" on public.chat_messages
  for select to authenticated using (public.chat_can_read(user_low, user_high));

create function public.chat_send(other_id uuid, message_body text, shared_content jsonb default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); lo uuid; hi uuid;
begin
  if me is null or other_id is null or me = other_id then raise exception 'Ungültiger Chat'; end if;
  lo := least(me,other_id); hi := greatest(me,other_id);
  perform public.chat_lock_pair(me, other_id);
  if not public.chat_can_read(lo,hi) then raise exception 'Chat nicht verfügbar'; end if;
  insert into public.chat_messages(user_low,user_high,sender,body,attachment)
    values (lo,hi,me,message_body,shared_content);
end;
$$;

revoke all on function public.chat_lock_pair(uuid,uuid) from public, anon, authenticated;
revoke all on function public.chat_my_code(), public.chat_request(uuid), public.chat_respond(uuid,boolean),
  public.chat_remove(uuid), public.chat_block(uuid,boolean), public.chat_contacts(),
  public.chat_can_read(uuid,uuid), public.chat_send(uuid,text,jsonb) from public, anon;
grant execute on function public.chat_my_code(), public.chat_request(uuid), public.chat_respond(uuid,boolean),
  public.chat_remove(uuid), public.chat_block(uuid,boolean), public.chat_contacts(),
  public.chat_can_read(uuid,uuid), public.chat_send(uuid,text,jsonb) to authenticated;
commit;
