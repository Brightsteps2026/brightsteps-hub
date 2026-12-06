-- Uptime alert (6 Dec 2026)
-- Every 5 minutes pg_cron calls the uptime-check edge function, which opens the Hub like a
-- browser. Two failures in a row = every admin gets an email ("The Hub is down") and a bell
-- notice; a "working again" email follows when it recovers.
-- Limit: this runs on Supabase. If Supabase itself is down, no alert can be sent.
--
-- See the state:   select * from hub_uptime;
-- Recent checks:   select * from hub_uptime_log order by checked_at desc limit 20;

create table if not exists public.hub_uptime (
  id int primary key default 1 check (id = 1),
  status text not null default 'up' check (status in ('up','down')),
  fails int not null default 0,
  down_since timestamptz,
  last_error text,
  checked_at timestamptz
);
insert into public.hub_uptime (id) values (1) on conflict do nothing;

create table if not exists public.hub_uptime_log (
  id bigserial primary key,
  checked_at timestamptz not null default now(),
  ok boolean not null,
  ms int,
  error text
);
alter table public.hub_uptime enable row level security;
alter table public.hub_uptime_log enable row level security;
revoke all on public.hub_uptime, public.hub_uptime_log from anon, authenticated;

create or replace function public.hub_uptime_kick()
returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select secret, function_url into c from public.push_config where id = 1;
  if c.secret is null then return; end if;
  perform net.http_post(
    url := regexp_replace(c.function_url, '/push$', '/uptime-check'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret),
    timeout_milliseconds := 30000
  );
  delete from public.hub_uptime_log where checked_at < now() - interval '30 days';
end $$;
revoke all on function public.hub_uptime_kick() from public, anon, authenticated;

select cron.schedule('hub-uptime-check', '*/5 * * * *', 'select public.hub_uptime_kick()');
