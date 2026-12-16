-- Nach inbox-setup.sql im Supabase SQL Editor ausführen.
begin;

create table public.forum_push_settings (
  id boolean primary key default true check (id),
  vapid_public_key text check (vapid_public_key is null or vapid_public_key ~ '^B[A-Za-z0-9_-]{86}$')
);
insert into public.forum_push_settings(id) values (true);

create table public.forum_push_subscriptions (
  endpoint text primary key,
  owner_id uuid not null references public.forum_profiles(user_id) on delete cascade,
  p256dh text not null,
  auth_secret text not null,
  updated_at timestamptz not null default now()
);
create index forum_push_subscriptions_owner on public.forum_push_subscriptions(owner_id);
alter table public.forum_push_settings enable row level security;
alter table public.forum_push_subscriptions enable row level security;
revoke all on public.forum_push_settings, public.forum_push_subscriptions from public, anon, authenticated;

create function public.forum_push_public_key() returns text
language sql stable security definer set search_path = ''
as $$
  select vapid_public_key from public.forum_push_settings
  where id and auth.uid() is not null;
$$;

create function public.forum_push_subscribe(target_endpoint text, client_key text, client_auth text) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.forum_profiles where user_id = me) then
    raise exception 'Forum-Anmeldung erforderlich';
  end if;
  if (select vapid_public_key from public.forum_push_settings where id) is null then
    raise exception 'Push-Mitteilungen sind noch nicht eingerichtet';
  end if;
  if target_endpoint is null or length(target_endpoint) > 2048
    or target_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+[.]push[.]apple[.]com)/[^[:space:]#]*$'
    or client_key is null or client_key !~ '^B[A-Za-z0-9_-]{86}$'
    or client_auth is null or client_auth !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Ungültige Push-Anmeldung';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || ':push', 0));
  if not exists (select 1 from public.forum_push_subscriptions where endpoint = target_endpoint and owner_id = me)
    and (select count(*) from public.forum_push_subscriptions where owner_id = me) >= 10 then
    raise exception 'Zu viele Geräte für Push-Mitteilungen registriert';
  end if;
  insert into public.forum_push_subscriptions(endpoint,owner_id,p256dh,auth_secret)
    values (target_endpoint,me,client_key,client_auth)
  on conflict (endpoint) do update set p256dh = excluded.p256dh,
    auth_secret = excluded.auth_secret, updated_at = now()
    where public.forum_push_subscriptions.owner_id = me;
  if not found then
    raise exception 'Dieses Gerät ist bereits für ein anderes Konto registriert';
  end if;
end;
$$;

create function public.forum_push_unsubscribe(target_endpoint text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.forum_push_subscriptions
  where owner_id = auth.uid() and endpoint = target_endpoint;
$$;

-- Diese Funktionen sind ausschließlich für die serverseitige Edge Function.
create function public.forum_push_targets(notification_id bigint)
returns table (endpoint text, p256dh text, auth_secret text)
language sql stable security definer set search_path = ''
as $$
  select s.endpoint, s.p256dh, s.auth_secret
  from public.forum_notifications n
  join public.forum_push_subscriptions s on s.owner_id = n.recipient
  where n.id = notification_id and (
    (n.kind = 'private' and exists (
      select 1 from public.chat_friendships f
      where f.user_low = least(n.recipient,n.actor) and f.user_high = greatest(n.recipient,n.actor)
        and (f.state = 'accepted' or exists (
          select 1 from public.forum_admins a where a.user_id in (n.recipient,n.actor)
        ))
    ) and not exists (
      select 1 from public.chat_blocks b
      where (b.blocker = n.recipient and b.blocked = n.actor)
         or (b.blocker = n.actor and b.blocked = n.recipient)
    ))
    or (n.kind = 'group' and exists (
      select 1 from public.group_chat_members m
      where m.group_id = n.group_id and m.user_id = n.recipient and m.status = 'accepted'
    ))
    or (n.kind = 'request' and exists (
      select 1 from public.chat_friendships f
      where f.user_low = least(n.recipient,n.actor) and f.user_high = greatest(n.recipient,n.actor)
        and f.state = 'pending' and f.requester = n.actor
    ) and not exists (
      select 1 from public.chat_blocks b
      where (b.blocker = n.recipient and b.blocked = n.actor)
         or (b.blocker = n.actor and b.blocked = n.recipient)
    ))
  );
$$;

create function public.forum_push_remove_expired(target_endpoint text, expected_key text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.forum_push_subscriptions
  where endpoint = target_endpoint and p256dh = expected_key;
$$;

revoke all on function public.forum_push_public_key(), public.forum_push_subscribe(text,text,text),
  public.forum_push_unsubscribe(text) from public, anon;
grant execute on function public.forum_push_public_key(), public.forum_push_subscribe(text,text,text),
  public.forum_push_unsubscribe(text) to authenticated;
revoke all on function public.forum_push_targets(bigint), public.forum_push_remove_expired(text,text)
  from public, anon, authenticated;
grant execute on function public.forum_push_targets(bigint), public.forum_push_remove_expired(text,text)
  to service_role;
commit;
