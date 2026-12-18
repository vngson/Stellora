-- Run after enabling pg_cron in the Supabase dashboard.
select cron.schedule('stellora-retention', '15 19 * * *', $$select public.expire_locations()$$);
-- 19:15 UTC = 02:15 Asia/Ho_Chi_Minh the next day.
