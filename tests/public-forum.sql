-- Nur nach allen Setup-Skripten in einer isolierten Testdatenbank ausführen.
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-000000000001');
insert into public.forum_profiles(user_id,display_name) values ('00000000-0000-0000-0000-000000000001','Test');
insert into public.forum_media(id,owner_id,mime,file_name,byte_size,linked) values
  ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','image/png','post.png',1,true),
  ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000001','image/png','private.png',1,true);
insert into storage.objects(bucket_id,name,metadata) values
  ('mindfulme-media','00000000-0000-0000-0000-000000000011','{"size":1,"mimetype":"image/png"}'),
  ('mindfulme-media','00000000-0000-0000-0000-000000000012','{"size":1,"mimetype":"image/png"}');
insert into public.forum_posts(author_id,channel,body,attachment,media_id)
values ('00000000-0000-0000-0000-000000000001','allgemein','Öffentlich','{"title":"Test","details":{}}',
  '00000000-0000-0000-0000-000000000011');
insert into public.forum_comments(post_id,author_id,body)
select id,'00000000-0000-0000-0000-000000000001','Kommentar' from public.forum_posts;
set local role anon;
do $$
declare post_id bigint; failed boolean := false;
begin
  select id into post_id from public.public_forum_posts('allgemein');
  if post_id is null or (select display_name from public.public_forum_posts('allgemein')) <> 'Test'
    or (select body from public.public_forum_comments('allgemein')) <> 'Kommentar'
    or public.public_forum_attachment(post_id)->>'title' <> 'Test'
    then raise exception 'Public forum content is unavailable'; end if;
  if not exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-000000000011')
    or exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-000000000012')
    then raise exception 'Public storage access is incorrect'; end if;
  if exists (select 1 from public.public_forum_media_info('00000000-0000-0000-0000-000000000012'))
    then raise exception 'Private media information leaked'; end if;
  begin execute 'select * from public.forum_profiles'; exception when insufficient_privilege then failed := true; end;
  if not failed then raise exception 'Anon can read profile table directly'; end if;
  failed := false;
  begin execute 'insert into public.forum_posts(author_id,channel,body) values (''00000000-0000-0000-0000-000000000001'',''allgemein'',''test'')';
    exception when insufficient_privilege then failed := true; end;
  if not failed then raise exception 'Anon can write posts'; end if;
end;
$$;
rollback;
