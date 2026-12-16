-- Nach tests/admin-chat.sql in derselben isolierten Testdatenbank ausführen.
reset role;
\i /repo/push-setup.sql
update public.forum_push_settings set vapid_public_key = 'B' || repeat('a',86);

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.forum_push_subscribe(
  'https://fcm.googleapis.com/fcm/send/example', 'B' || repeat('a',86), repeat('a',22)
);
do $$
declare rejected boolean := false;
begin
  begin perform public.forum_push_subscribe('https://example.com/evil','B' || repeat('a',86),repeat('a',22));
    exception when raise_exception then rejected := true; end;
  if not rejected then raise exception 'Untrusted push endpoint accepted'; end if;
  rejected := false;
  begin perform public.forum_push_targets(1); exception when insufficient_privilege then rejected := true; end;
  if not rejected then raise exception 'Client can read other users push subscriptions'; end if;
end;
$$;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare rejected boolean := false;
begin
  begin perform public.forum_push_subscribe(
    'https://fcm.googleapis.com/fcm/send/example','B' || repeat('b',86),repeat('b',22)
  ); exception when raise_exception then rejected := true; end;
  if not rejected then raise exception 'Another user can take over a subscription'; end if;
  perform public.forum_push_unsubscribe('https://fcm.googleapis.com/fcm/send/example');
end;
$$;

reset role;
insert into public.forum_notifications(recipient,actor,kind)
  values ('00000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','request');
select set_config('test.notification_id',(select max(id)::text from public.forum_notifications),false);
set role service_role;
do $$
begin
  if not exists (select 1 from public.forum_push_targets(current_setting('test.notification_id')::bigint)) then
    raise exception 'An active friend request did not produce a push target';
  end if;
end;
$$;
reset role;
update public.chat_friendships set state = 'removed'
where user_low = '00000000-0000-0000-0000-000000000001'
  and user_high = '00000000-0000-0000-0000-000000000003';
set role service_role;
do $$
begin
  if exists (select 1 from public.forum_push_targets(current_setting('test.notification_id')::bigint)) then
    raise exception 'Removed friend request still produces a push target';
  end if;
end;
$$;
