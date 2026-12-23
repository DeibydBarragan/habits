-- Run once on supabase-habits only after the production route is available.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create or replace function journal.dispatch_reminders(probe boolean default false)
returns bigint language plpgsql security invoker set search_path='' as $$
declare nonce uuid;
begin
  delete from journal.dispatch_tickets where expires_at<=now();
  if not probe and not exists(select from journal.push_devices d join public.activity_plans a using(user_id)
    where a.reminder is not null) then return null; end if;
  insert into journal.dispatch_tickets default values returning ticket into nonce;
  return net.http_post(url:='https://habits-gamma-ten.vercel.app/api/reminders',
    body:='{}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','X-Dispatch',nonce),
    timeout_milliseconds:=30000);
end $$;
revoke all on function journal.dispatch_reminders(boolean) from public,anon,authenticated;
select cron.schedule('habits-reminders','* * * * *','select journal.dispatch_reminders()');
select journal.dispatch_reminders(true) as request_id;
