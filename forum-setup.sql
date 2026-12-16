-- Forum setup for Supabase. Run in the project's SQL Editor.
-- Admins must be added separately by a project administrator in the SQL Editor.

begin;

do $$
begin
  if to_regclass('public.forum_admins') is not null
    or to_regclass('public.forum_profiles') is not null
    or to_regclass('public.forum_posts') is not null
    or to_regclass('public.forum_comments') is not null
    or to_regprocedure('public.is_forum_admin()') is not null then
    raise exception 'Forum objects already exist. Review the existing configuration before proceeding.';
  end if;
end;
$$;

create table if not exists public.forum_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.forum_admins enable row level security;
revoke all on public.forum_admins from public, anon, authenticated;

create or replace function public.is_forum_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.forum_admins where user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_forum_admin() from public, anon;
grant execute on function public.is_forum_admin() to authenticated;

create table if not exists public.forum_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40)
);
create unique index forum_profiles_display_name_ci_unique
  on public.forum_profiles (lower(btrim(display_name)));

create or replace function public.forum_nickname_available(target_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select target_name is not null
    and char_length(btrim(target_name)) between 1 and 40
    and not exists (
      select 1 from public.forum_profiles
      where lower(btrim(display_name)) = lower(btrim(target_name))
    );
$$;
revoke all on function public.forum_nickname_available(text) from public;
grant execute on function public.forum_nickname_available(text) to anon, authenticated;

create or replace function public.create_forum_profile_for_auth_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare requested_name text := nullif(btrim(new.raw_user_meta_data->>'display_name'), '');
begin
  if requested_name is not null then
    insert into public.forum_profiles (user_id, display_name)
      values (new.id, requested_name);
  end if;
  return new;
end;
$$;
revoke all on function public.create_forum_profile_for_auth_user() from public, anon, authenticated;
create trigger create_forum_profile_after_signup
  after insert on auth.users
  for each row execute function public.create_forum_profile_for_auth_user();

alter table public.forum_profiles enable row level security;
revoke all on public.forum_profiles from public, anon, authenticated;
grant select, insert, update on public.forum_profiles to authenticated;

drop policy if exists "Forum members can read profiles" on public.forum_profiles;
create policy "Forum members can read profiles" on public.forum_profiles
  for select to authenticated using (true);
drop policy if exists "Members create their own profile" on public.forum_profiles;
create policy "Members create their own profile" on public.forum_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Members update their own profile" on public.forum_profiles;
create policy "Members update their own profile" on public.forum_profiles
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create table if not exists public.forum_posts (
  id bigint generated always as identity primary key,
  author_id uuid not null references public.forum_profiles (user_id) on delete cascade,
  channel text not null check (channel in ('allgemein', 'rezepte', 'bewegung', 'plaene', 'admin')),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  attachment jsonb,
  has_attachment boolean generated always as (attachment is not null) stored,
  created_at timestamptz not null default now(),
  check (attachment is null or octet_length(attachment::text) <= 1500000)
);
create index if not exists forum_posts_channel_created on public.forum_posts (channel, created_at desc, id desc);
alter table public.forum_posts enable row level security;
revoke all on public.forum_posts from public, anon, authenticated;
grant select, insert, delete on public.forum_posts to authenticated;
grant usage, select on sequence public.forum_posts_id_seq to authenticated;

drop policy if exists "Forum members read posts" on public.forum_posts;
create policy "Forum members read posts" on public.forum_posts
  for select to authenticated using (true);
drop policy if exists "Members post in permitted channels" on public.forum_posts;
create policy "Members post in permitted channels" on public.forum_posts
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and (channel <> 'admin' or (select public.is_forum_admin()))
  );
drop policy if exists "Authors and admins delete posts" on public.forum_posts;
create policy "Authors and admins delete posts" on public.forum_posts
  for delete to authenticated using (
    author_id = (select auth.uid()) or (select public.is_forum_admin())
  );

create table if not exists public.forum_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.forum_posts (id) on delete cascade,
  author_id uuid not null references public.forum_profiles (user_id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists forum_comments_post_created on public.forum_comments (post_id, created_at, id);
alter table public.forum_comments enable row level security;
revoke all on public.forum_comments from public, anon, authenticated;
grant select, insert, delete on public.forum_comments to authenticated;
grant usage, select on sequence public.forum_comments_id_seq to authenticated;

drop policy if exists "Forum members read comments" on public.forum_comments;
create policy "Forum members read comments" on public.forum_comments
  for select to authenticated using (true);
drop policy if exists "Members comment in permitted channels" on public.forum_comments;
create policy "Members comment in permitted channels" on public.forum_comments
  for insert to authenticated with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.forum_posts
      where id = post_id and (channel <> 'admin' or (select public.is_forum_admin()))
    )
  );
drop policy if exists "Authors and admins delete comments" on public.forum_comments;
create policy "Authors and admins delete comments" on public.forum_comments
  for delete to authenticated using (
    author_id = (select auth.uid()) or (select public.is_forum_admin())
  );

commit;
