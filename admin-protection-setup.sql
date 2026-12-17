-- Nach admin-chat-setup.sql im Supabase SQL Editor ausführen.
begin;

lock table public.chat_blocks in share row exclusive mode;

-- Vorhandene Sperren gegen dieses Admin-Konto aufheben; vom Admin selbst
-- gesetzte Sperren bleiben bestehen.
delete from public.chat_blocks
where blocked = '24f73baf-7fe1-4f29-b992-0d5d1515b341'::uuid;

create function public.chat_protect_admin() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.blocked = '24f73baf-7fe1-4f29-b992-0d5d1515b341'::uuid then
    raise exception 'Dieses Admin-Konto kann nicht blockiert werden';
  end if;
  return new;
end;
$$;

revoke all on function public.chat_protect_admin() from public, anon, authenticated;

create trigger protect_specific_admin
  before insert or update of blocked on public.chat_blocks
  for each row execute function public.chat_protect_admin();

commit;
