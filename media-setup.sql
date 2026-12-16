-- Einmalig nach group-chat-setup.sql im selben Supabase-Projekt ausführen.
begin;

do $$
begin
  if exists (select 1 from storage.buckets where id = 'mindfulme-media') then
    raise exception 'Bucket mindfulme-media existiert bereits; bitte die bestehende Konfiguration prüfen';
  end if;
end;
$$;
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('mindfulme-media','mindfulme-media',false,26214400,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']);

create table public.forum_media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.forum_profiles(user_id) on delete cascade,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime')),
  file_name text not null check (char_length(file_name) between 1 and 255),
  byte_size integer not null check (byte_size > 0 and byte_size <= case when mime like 'image/%' then 5242880 else 26214400 end),
  linked boolean not null default false,
  cleanup boolean not null default false,
  created_at timestamptz not null default now()
);
-- Ein gelöschtes Konto kann verwaiste Dateien hinterlassen; die Projektadministration
-- muss solche Dateien gegebenenfalls über die Storage-API oder das Dashboard entfernen.
create table public.forum_media_orphans (
  id uuid primary key,
  owner_id uuid not null
);
alter table public.forum_media enable row level security;
alter table public.forum_media_orphans enable row level security;
revoke all on public.forum_media, public.forum_media_orphans from public, anon, authenticated;

alter table public.forum_profiles add column avatar_media uuid references public.forum_media(id);
alter table public.forum_posts add column media_id uuid references public.forum_media(id);
alter table public.chat_messages add column media_id uuid references public.forum_media(id);
alter table public.group_chat_messages add column media_id uuid references public.forum_media(id);

alter table public.forum_posts drop constraint forum_posts_body_check;
alter table public.forum_posts add check (char_length(btrim(body)) between 1 and 4000 or (body = '' and media_id is not null));
alter table public.chat_messages drop constraint chat_messages_body_check;
alter table public.chat_messages add check (char_length(btrim(body)) between 1 and 4000 or (body = '' and media_id is not null));
alter table public.group_chat_messages drop constraint group_chat_messages_body_check;
alter table public.group_chat_messages add check (char_length(btrim(body)) between 1 and 4000 or (body = '' and media_id is not null));

revoke insert, update on public.forum_profiles from authenticated;
grant insert (user_id, display_name, bio) on public.forum_profiles to authenticated;
grant update (display_name, bio) on public.forum_profiles to authenticated;
revoke insert on public.forum_posts from authenticated;
grant insert (author_id, channel, body, attachment) on public.forum_posts to authenticated;

create function public.media_begin(file_type text, original_name text, total_bytes integer) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); result uuid;
begin
  if me is null or not exists (select 1 from public.forum_profiles where user_id = me) then
    raise exception 'Forum-Anmeldung erforderlich';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('forum-media:' || me::text, 0));
  if (select count(*) from public.forum_media where owner_id = me and not linked) >= 3 then
    raise exception 'Zu viele unvollständige Uploads. Bitte später erneut versuchen';
  end if;
  insert into public.forum_media(owner_id,mime,file_name,byte_size)
    values (me,file_type,original_name,total_bytes) returning id into result;
  return result;
end;
$$;

create function public.media_can_upload(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.forum_media m
    where m.id::text = object_name and m.owner_id = auth.uid() and not m.linked and not m.cleanup);
$$;

create function public.media_can_read(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.forum_media m where m.id::text = object_name and (
      (m.owner_id = auth.uid() and not m.linked)
      or (m.linked and (
        exists (select 1 from public.forum_profiles p where p.avatar_media = m.id)
        or exists (select 1 from public.forum_posts p where p.media_id = m.id)
        or exists (select 1 from public.chat_messages c where c.media_id = m.id and public.chat_can_read(c.user_low,c.user_high))
        or exists (select 1 from public.group_chat_messages g where g.media_id = m.id and public.group_is_member(g.group_id))
      ))
    ))
    or exists (select 1 from public.forum_media_orphans o where o.id::text = object_name and o.owner_id = auth.uid())
  );
$$;

create function public.media_can_delete(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.forum_media m
    where m.id::text = object_name and m.owner_id = auth.uid() and not m.linked)
    or exists (select 1 from public.forum_media_orphans o where o.id::text = object_name and o.owner_id = auth.uid());
$$;

create function public.media_claim(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.forum_media m set linked = true
    where m.id = target and m.owner_id = auth.uid() and not m.linked and not m.cleanup
      and exists (select 1 from storage.objects o where o.bucket_id = 'mindfulme-media' and o.name = m.id::text
        and o.metadata->>'size' = m.byte_size::text and o.metadata->>'mimetype' = m.mime);
  if not found then raise exception 'Datei nicht verfügbar oder ungültig'; end if;
end;
$$;

create function public.media_info(target uuid)
returns table (object_name text, mime text, file_name text, byte_size integer)
language sql stable security definer set search_path = ''
as $$
  select m.id::text, m.mime, m.file_name, m.byte_size from public.forum_media m
  where m.id = target and m.linked and public.media_can_read(m.id::text);
$$;

create function public.media_cleanup_candidates() returns table (object_name text)
language sql stable security definer set search_path = ''
as $$
  select m.id::text from public.forum_media m where m.owner_id = auth.uid() and not m.linked
    and (m.cleanup or m.created_at < now() - interval '24 hours')
  union
  select o.id::text from public.forum_media_orphans o where o.owner_id = auth.uid();
$$;

create function public.media_forget(target uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare removed integer := 0; extra integer;
begin
  if not public.media_can_delete(target::text) then raise exception 'Datei kann nicht entfernt werden'; end if;
  if exists (select 1 from storage.objects where bucket_id = 'mindfulme-media' and name = target::text) then
    raise exception 'Datei muss zuerst aus dem Speicher entfernt werden';
  end if;
  delete from public.forum_media where id = target and owner_id = auth.uid() and not linked;
  get diagnostics removed = row_count;
  delete from public.forum_media_orphans where id = target and owner_id = auth.uid();
  get diagnostics extra = row_count;
  if removed + extra = 0 then raise exception 'Datei nicht gefunden'; end if;
end;
$$;

create function public.profile_save(new_bio text, target uuid, remove_avatar boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.forum_profiles where user_id = auth.uid() for update;
  if not found then raise exception 'Profil nicht gefunden'; end if;
  if new_bio is null or remove_avatar is null or (target is not null and remove_avatar) then raise exception 'Ungültiges Profil'; end if;
  if target is not null then
    if not exists (select 1 from public.forum_media where id = target and owner_id = auth.uid() and mime like 'image/%') then
      raise exception 'Bitte wähle ein Bild';
    end if;
    perform public.media_claim(target);
  end if;
  update public.forum_profiles set bio = new_bio,
    avatar_media = case when target is not null then target when remove_avatar then null else avatar_media end
    where user_id = auth.uid();
end;
$$;

create function public.media_post(target_channel text, message_body text, shared_content jsonb, target_media uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or (target_channel = 'admin' and not public.is_forum_admin()) then
    raise exception 'Keine Berechtigung für diesen Kanal';
  end if;
  perform public.media_claim(target_media);
  insert into public.forum_posts(author_id,channel,body,attachment,media_id)
    values (auth.uid(),target_channel,message_body,shared_content,target_media);
end;
$$;

create function public.media_direct_message(other_id uuid, message_body text, shared_content jsonb, target_media uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare me uuid := auth.uid(); lo uuid; hi uuid;
begin
  if me is null or other_id is null or me = other_id then raise exception 'Ungültiger Chat'; end if;
  lo := least(me,other_id); hi := greatest(me,other_id);
  perform public.chat_lock_pair(me,other_id);
  if not public.chat_can_read(lo,hi) then raise exception 'Chat nicht verfügbar'; end if;
  perform public.media_claim(target_media);
  insert into public.chat_messages(user_low,user_high,sender,body,attachment,media_id)
    values (lo,hi,me,message_body,shared_content,target_media);
end;
$$;

create function public.media_group_message(target_group uuid, message_body text, target_media uuid) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.group_chats where id = target_group for update;
  if not found or not public.group_is_member(target_group) then raise exception 'Gruppe nicht verfügbar'; end if;
  perform public.media_claim(target_media);
  insert into public.group_chat_messages(group_id,sender,body,media_id)
    values (target_group,auth.uid(),message_body,target_media);
end;
$$;

create function public.media_unlink_reference() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'forum_profiles' then
    if old.avatar_media is not null and old.avatar_media is distinct from new.avatar_media then
      update public.forum_media set linked = false, cleanup = true where id = old.avatar_media;
    end if;
  elsif old.media_id is not null then
    update public.forum_media set linked = false, cleanup = true where id = old.media_id;
  end if;
  return null;
end;
$$;
create function public.media_record_orphan() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from storage.objects where bucket_id = 'mindfulme-media' and name = old.id::text) then
    insert into public.forum_media_orphans(id,owner_id) values (old.id,old.owner_id) on conflict do nothing;
  end if;
  return old;
end;
$$;
create trigger media_record_orphan before delete on public.forum_media
  for each row execute function public.media_record_orphan();
create trigger avatar_remove_old after update of avatar_media on public.forum_profiles
  for each row execute function public.media_unlink_reference();
create trigger forum_post_remove_media after delete on public.forum_posts
  for each row execute function public.media_unlink_reference();
create trigger chat_message_remove_media after delete on public.chat_messages
  for each row execute function public.media_unlink_reference();
create trigger group_message_remove_media after delete on public.group_chat_messages
  for each row execute function public.media_unlink_reference();

create policy "Prepared media may be uploaded" on storage.objects for insert to authenticated
  with check (bucket_id = 'mindfulme-media' and public.media_can_upload(name));
create policy "Authorized members read media" on storage.objects for select to authenticated
  using (bucket_id = 'mindfulme-media' and public.media_can_read(name));
create policy "Owners remove unlinked media" on storage.objects for delete to authenticated
  using (bucket_id = 'mindfulme-media' and public.media_can_delete(name));

revoke all on function public.media_claim(uuid), public.media_unlink_reference(), public.media_record_orphan() from public, anon, authenticated;
revoke all on function public.media_begin(text,text,integer), public.media_can_upload(text), public.media_can_read(text),
  public.media_can_delete(text), public.media_info(uuid), public.media_cleanup_candidates(), public.media_forget(uuid),
  public.profile_save(text,uuid,boolean), public.media_post(text,text,jsonb,uuid),
  public.media_direct_message(uuid,text,jsonb,uuid), public.media_group_message(uuid,text,uuid) from public, anon;
grant execute on function public.media_begin(text,text,integer), public.media_can_upload(text), public.media_can_read(text),
  public.media_can_delete(text), public.media_info(uuid), public.media_cleanup_candidates(), public.media_forget(uuid),
  public.profile_save(text,uuid,boolean), public.media_post(text,text,jsonb,uuid),
  public.media_direct_message(uuid,text,jsonb,uuid), public.media_group_message(uuid,text,uuid) to authenticated;
commit;
