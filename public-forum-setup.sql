-- Achtung: Alle bisherigen und künftigen Forum-Beiträge, Kommentare und
-- zugehörigen Anhänge werden öffentlich lesbar, auch ohne Forum-Konto.
-- Private Chats, Gruppen und Mitgliederprofile bleiben ausgeschlossen.
begin;

create function public.public_forum_posts(target_channel text)
returns table (id bigint, body text, created_at timestamptz, has_attachment boolean, media_id uuid, display_name text)
language sql stable security definer set search_path = ''
as $$
  select p.id, p.body, p.created_at, p.has_attachment, p.media_id, f.display_name
  from public.forum_posts p join public.forum_profiles f on f.user_id = p.author_id
  where p.channel = target_channel
  order by p.created_at desc, p.id desc limit 50;
$$;

create function public.public_forum_comments(target_channel text)
returns table (id bigint, post_id bigint, body text, created_at timestamptz, display_name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.post_id, c.body, c.created_at, f.display_name
  from public.forum_comments c
  join public.forum_profiles f on f.user_id = c.author_id
  where c.post_id in (
    select p.id from public.forum_posts p where p.channel = target_channel
    order by p.created_at desc, p.id desc limit 50
  )
  order by c.created_at asc, c.id asc limit 1000;
$$;

create function public.public_forum_attachment(target_id bigint) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select p.attachment from public.forum_posts p where p.id = target_id;
$$;

create function public.public_forum_media(object_name text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.forum_media m
    join public.forum_posts p on p.media_id = m.id
    where m.id::text = object_name and m.linked);
$$;

create function public.public_forum_media_info(target uuid)
returns table (object_name text, mime text, file_name text, byte_size integer)
language sql stable security definer set search_path = ''
as $$
  select m.id::text, m.mime, m.file_name, m.byte_size from public.forum_media m
  where m.id = target and public.public_forum_media(m.id::text);
$$;

create policy "Public can read forum media" on storage.objects for select to anon
  using (bucket_id = 'mindfulme-media' and public.public_forum_media(name));

revoke all on function public.public_forum_posts(text), public.public_forum_comments(text),
  public.public_forum_attachment(bigint), public.public_forum_media(text), public.public_forum_media_info(uuid)
  from public;
grant execute on function public.public_forum_posts(text), public.public_forum_comments(text),
  public.public_forum_attachment(bigint), public.public_forum_media(text), public.public_forum_media_info(uuid)
  to anon, authenticated;
commit;
