-- Hay Wagon: время сервера и для игроков без аккаунта — чтобы сезон «Ярмарки» нельзя было перемотать часами.
-- Выполнить один раз в Supabase: Dashboard → SQL Editor → вставить файл целиком → Run (после 002_server_time.sql).
-- Функция отдаёт только текущее время, к данным игроков доступа не даёт. После этого — FEATURES.guestClock = true
-- в src/features.ts.
grant execute on function public.server_now() to anon;
