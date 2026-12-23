-- monday allows 10,000 API calls a day; a sync every minute used most of them (8,028 on 23 Dec 2026).
-- Matan asked for once an hour. Every sync looks back 2 days, so nothing is missed in between, and opening
-- the app still syncs straight away. The same job name replaces the every-minute schedule.
select cron.schedule('mwp-leads-sync', '7 * * * *', 'select public.cron_sync()');
