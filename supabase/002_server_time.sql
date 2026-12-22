-- Harvest Loop: время сервера — защита от перевода часов на ферме (src/farm/clock.ts).
-- Выполнить один раз в Supabase: Dashboard → SQL Editor → вставить файл целиком → Run (после 001_init.sql).
create or replace function public.server_now()
returns bigint
language sql
stable
set search_path = ''
as $$
  select (extract(epoch from now()) * 1000)::bigint;
$$;

revoke all on function public.server_now() from public, anon;
grant execute on function public.server_now() to authenticated;
