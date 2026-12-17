-- Nach tests/admin-chat.sql in derselben isolierten Testdatenbank ausführen.
reset role;
insert into auth.users(id) values ('24f73baf-7fe1-4f29-b992-0d5d1515b341');
insert into public.forum_profiles(user_id,display_name)
values ('24f73baf-7fe1-4f29-b992-0d5d1515b341','Geschützter Admin');
insert into public.forum_admins(user_id) values ('24f73baf-7fe1-4f29-b992-0d5d1515b341');
insert into public.chat_blocks(blocker,blocked)
values
 ('00000000-0000-0000-0000-000000000001','24f73baf-7fe1-4f29-b992-0d5d1515b341'),
 ('24f73baf-7fe1-4f29-b992-0d5d1515b341','00000000-0000-0000-0000-000000000003');
\i /repo/admin-protection-setup.sql
do $$
begin
  if exists (select 1 from public.chat_blocks where blocked = '24f73baf-7fe1-4f29-b992-0d5d1515b341') then
    raise exception 'Existing block was not removed';
  end if;
  if not exists (select 1 from public.chat_blocks where blocker = '24f73baf-7fe1-4f29-b992-0d5d1515b341'
    and blocked = '00000000-0000-0000-0000-000000000003') then
    raise exception 'Admin-initiated block was removed';
  end if;
end;
$$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
select public.chat_open_admin('24f73baf-7fe1-4f29-b992-0d5d1515b341');
do $$
declare rejected boolean := false;
begin
  begin
    perform public.chat_block('24f73baf-7fe1-4f29-b992-0d5d1515b341',true);
  exception when raise_exception then rejected := true;
  end;
  if not rejected then raise exception 'Protected admin can still be blocked'; end if;
  perform public.chat_send('24f73baf-7fe1-4f29-b992-0d5d1515b341','Hallo',null);
end;
$$;
