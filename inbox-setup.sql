-- Nach admin-chat-setup.sql ausführen. Die Inbox enthält keine Nachrichtentexte.
begin;

create table public.forum_notifications (
  id bigint generated always as identity primary key,
  recipient uuid not null references public.forum_profiles(user_id) on delete cascade,
  actor uuid not null references public.forum_profiles(user_id) on delete cascade,
  kind text not null check (kind in ('private','group','request')),
  group_id uuid references public.group_chats(id) on delete cascade,
  created_at timestamptz not null default now(),
  check ((kind = 'group') = (group_id is not null))
);
create index forum_notifications_recipient on public.forum_notifications(recipient,id desc);
alter table public.forum_notifications enable row level security;
revoke all on public.forum_notifications from public, anon, authenticated;

create function public.forum_notify_private() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.forum_notifications(recipient,actor,kind)
    values (case when new.sender = new.user_low then new.user_high else new.user_low end, new.sender, 'private');
  return new;
end;
$$;
create trigger forum_notify_private after insert on public.chat_messages
  for each row execute function public.forum_notify_private();

create function public.forum_notify_group() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.forum_notifications(recipient,actor,kind,group_id)
    select user_id,new.sender,'group',new.group_id from public.group_chat_members
    where group_id = new.group_id and status = 'accepted' and user_id <> new.sender;
  return new;
end;
$$;
create trigger forum_notify_group after insert on public.group_chat_messages
  for each row execute function public.forum_notify_group();

create function public.forum_notify_request() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.state = 'pending' and
    (tg_op = 'INSERT' or old.state is distinct from new.state or old.requester is distinct from new.requester) then
    insert into public.forum_notifications(recipient,actor,kind)
      values (case when new.requester = new.user_low then new.user_high else new.user_low end, new.requester, 'request');
  end if;
  return new;
end;
$$;
create trigger forum_notify_request after insert or update on public.chat_friendships
  for each row execute function public.forum_notify_request();

create function public.forum_inbox()
returns table (id bigint, kind text, actor_id uuid, actor_name text, group_id uuid, group_name text, created_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select n.id,n.kind,n.actor,p.display_name,n.group_id,g.name,n.created_at
  from public.forum_notifications n
  join public.forum_profiles p on p.user_id = n.actor
  left join public.group_chats g on g.id = n.group_id
  where n.recipient = auth.uid() and (
    (n.kind = 'private' and public.chat_can_read(least(n.recipient,n.actor),greatest(n.recipient,n.actor)))
    or (n.kind = 'group' and public.group_is_member(n.group_id))
    or (n.kind = 'request' and exists (
      select 1 from public.chat_friendships f
      where f.user_low = least(n.recipient,n.actor) and f.user_high = greatest(n.recipient,n.actor)
        and f.state = 'pending' and f.requester = n.actor
        and not exists (select 1 from public.chat_blocks b
          where (b.blocker = n.recipient and b.blocked = n.actor)
             or (b.blocker = n.actor and b.blocked = n.recipient))
    ))
  )
  order by n.id desc limit 100;
$$;

create function public.forum_inbox_dismiss(notification_id bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.forum_notifications where id = notification_id and recipient = auth.uid();
  if not found then raise exception 'Benachrichtigung nicht gefunden'; end if;
end;
$$;

revoke all on function public.forum_notify_private(), public.forum_notify_group(), public.forum_notify_request()
  from public, anon, authenticated;
revoke all on function public.forum_inbox(), public.forum_inbox_dismiss(bigint) from public, anon;
grant execute on function public.forum_inbox(), public.forum_inbox_dismiss(bigint) to authenticated;
commit;
