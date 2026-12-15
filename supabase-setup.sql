-- Run in the Supabase SQL Editor for this project.
-- Each authenticated account can access only its own tracker state.
create table if not exists public.alltagtracker_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  version bigint not null default 1,
  updated_at timestamptz not null default now()
);

alter table public.alltagtracker_state enable row level security;

revoke all on public.alltagtracker_state from anon;
grant select, insert, update, delete on public.alltagtracker_state to authenticated;

drop policy if exists "Users read their own tracker" on public.alltagtracker_state;
create policy "Users read their own tracker"
  on public.alltagtracker_state for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users create their own tracker" on public.alltagtracker_state;
create policy "Users create their own tracker"
  on public.alltagtracker_state for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update their own tracker" on public.alltagtracker_state;
create policy "Users update their own tracker"
  on public.alltagtracker_state for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete their own tracker" on public.alltagtracker_state;
create policy "Users delete their own tracker"
  on public.alltagtracker_state for delete to authenticated
  using ((select auth.uid()) = user_id);
