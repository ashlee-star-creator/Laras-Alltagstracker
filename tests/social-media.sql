-- Nur in einer isolierten Testdatenbank ausführen. storage.objects simuliert
-- hier die Storage-API; in Supabase dürfen Objekte nicht per SQL gelöscht werden.
begin;
insert into auth.users(id) values
  ('00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002'),
  ('00000000-0000-0000-0000-000000000003');
insert into public.forum_profiles(user_id,display_name) values
  ('00000000-0000-0000-0000-000000000001','A'),
  ('00000000-0000-0000-0000-000000000002','B'),
  ('00000000-0000-0000-0000-000000000003','C');

set local role authenticated;
do $$
declare
  a uuid := '00000000-0000-0000-0000-000000000001';
  b uuid := '00000000-0000-0000-0000-000000000002';
  c uuid := '00000000-0000-0000-0000-000000000003';
  code uuid; grp uuid; picture uuid; direct_media uuid; group_media uuid; large_media uuid;
  failed boolean;
begin
  perform set_config('request.jwt.claim.sub', b::text, true);
  code := public.chat_my_code();
  perform set_config('request.jwt.claim.sub', a::text, true);
  perform public.chat_request(code);
  perform set_config('request.jwt.claim.sub', b::text, true);
  perform public.chat_respond(a,true);
  perform set_config('request.jwt.claim.sub', a::text, true);
  if not exists (select 1 from public.profile_friends(a) where user_id = b) then raise exception 'Friend not in profile'; end if;

  failed := false;
  begin perform public.media_begin('image/png','large.png',5242881); exception when check_violation then failed := true; end;
  if not failed then raise exception 'Image size limit not enforced'; end if;
  failed := false;
  begin perform public.media_begin('video/mp4','large.mp4',26214401); exception when check_violation then failed := true; end;
  if not failed then raise exception 'Video size limit not enforced'; end if;
  failed := false;
  begin perform public.media_begin('text/html','bad.html',1); exception when check_violation then failed := true; end;
  if not failed then raise exception 'MIME type limit not enforced'; end if;

  picture := public.media_begin('image/png','profile.png',1);
  failed := false;
  begin perform public.profile_save('',picture,false); exception when raise_exception then failed := true; end;
  if not failed then raise exception 'Missing object accepted'; end if;
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',picture::text,'{"size":2,"mimetype":"image/png"}');
  failed := false;
  begin perform public.profile_save('',picture,false); exception when raise_exception then failed := true; end;
  if not failed then raise exception 'Wrong object size accepted'; end if;
  delete from storage.objects where bucket_id = 'mindfulme-media' and name = picture::text;
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',picture::text,'{"size":1,"mimetype":"video/mp4"}');
  failed := false;
  begin perform public.profile_save('',picture,false); exception when raise_exception then failed := true; end;
  if not failed then raise exception 'Wrong object MIME type accepted'; end if;
  delete from storage.objects where bucket_id = 'mindfulme-media' and name = picture::text;
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',picture::text,'{"size":1,"mimetype":"image/png"}');
  failed := false;
  begin perform public.media_post('admin','',null,picture); exception when raise_exception then failed := true; end;
  if not failed then raise exception 'Non-admin posted media in admin channel'; end if;
  perform public.profile_save('Bio',picture,false);
  perform set_config('request.jwt.claim.sub', c::text, true);
  if not exists (select 1 from storage.objects where name = picture::text) then raise exception 'Profile picture not visible'; end if;
  perform set_config('request.jwt.claim.sub', a::text, true);
  failed := false;
  begin execute format('update public.forum_profiles set avatar_media = %L where user_id = %L',picture,a); exception when insufficient_privilege then failed := true; end;
  if not failed then raise exception 'Direct avatar update permitted'; end if;
  perform public.profile_save('Bio',null,true);
  if not exists (select 1 from public.media_cleanup_candidates() where object_name = picture::text) then raise exception 'Removed avatar not queued'; end if;
  delete from storage.objects where name = picture::text;
  perform public.media_forget(picture);

  direct_media := public.media_begin('image/png','private.png',1);
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',direct_media::text,'{"size":1,"mimetype":"image/png"}');
  perform public.media_direct_message(b,'',null,direct_media);
  perform set_config('request.jwt.claim.sub', b::text, true);
  if not exists (select 1 from storage.objects where name = direct_media::text) then raise exception 'Friend cannot read private media'; end if;
  delete from storage.objects where name = direct_media::text;
  if not exists (select 1 from storage.objects where name = direct_media::text) then raise exception 'Friend deleted private media'; end if;
  perform set_config('request.jwt.claim.sub', c::text, true);
  if exists (select 1 from storage.objects where name = direct_media::text) then raise exception 'Nonfriend can read private media'; end if;

  perform set_config('request.jwt.claim.sub', a::text, true);
  grp := public.group_create('Test');
  perform public.group_invite(grp,b);
  group_media := public.media_begin('image/png','group.png',1);
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',group_media::text,'{"size":1,"mimetype":"image/png"}');
  perform public.media_group_message(grp,'',group_media);
  perform set_config('request.jwt.claim.sub', b::text, true);
  if exists (select 1 from storage.objects where name = group_media::text) then raise exception 'Pending member can read group media'; end if;
  perform public.group_respond(grp,true);
  if not exists (select 1 from storage.objects where name = group_media::text) then raise exception 'Accepted member cannot read group media'; end if;
  perform public.chat_block(a,true);
  if exists (select 1 from storage.objects where name = direct_media::text) then raise exception 'Blocked private media still readable'; end if;
  if not exists (select 1 from storage.objects where name = group_media::text) then raise exception 'Blocking incorrectly hides group media'; end if;
  perform public.group_leave(grp,null);
  if exists (select 1 from storage.objects where name = group_media::text) then raise exception 'Former group member can read group media'; end if;

  perform set_config('request.jwt.claim.sub', a::text, true);
  large_media := public.media_begin('video/mp4','video.mp4',26214400);
  insert into storage.objects(bucket_id,name,metadata)
    values ('mindfulme-media',large_media::text,'{"size":26214400,"mimetype":"video/mp4"}');
  perform public.media_post('allgemein','',null,large_media);
  if (select byte_size from public.media_info(large_media)) <> 26214400 then raise exception '25 MiB video not accepted'; end if;
  failed := false;
  begin
    execute format('insert into public.forum_posts(author_id,channel,body,media_id) values (%L,%L,%L,%L)',a,'allgemein','test',direct_media);
  exception when insufficient_privilege then failed := true;
  end;
  if not failed then raise exception 'Direct media linking permitted'; end if;
  delete from public.forum_posts where media_id = large_media;
  if exists (select 1 from public.media_info(large_media)) then raise exception 'Deleted post media still available'; end if;
  delete from storage.objects where name = large_media::text;
  perform public.media_forget(large_media);
end;
$$;
reset role;
do $$
begin
  if has_table_privilege('authenticated','public.forum_media','select')
    or has_function_privilege('anon','public.media_info(uuid)','execute')
    or (select public from storage.buckets where id = 'mindfulme-media')
    or exists (select 1 from public.forum_media where file_name in ('profile.png','video.mp4')) then
    raise exception 'Media privileges or cleanup are incorrect';
  end if;
end;
$$;
rollback;
