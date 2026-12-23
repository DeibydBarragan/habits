-- No endpoint or subscription keys in the browser-readable journal model.
create table if not exists journal.push_devices (
 id uuid primary key, user_id uuid not null references auth.users on delete cascade,
 endpoint text unique not null, keys jsonb not null
);
create table if not exists journal.push_delivery (
 device uuid references journal.push_devices on delete cascade,
 user_id uuid not null, habit_id uuid not null, day date not null,
 resume_at timestamptz, sent_at timestamptz,
 primary key(device,habit_id,day),
 foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
alter table journal.push_devices enable row level security;
alter table journal.push_delivery enable row level security;
revoke all on journal.push_devices,journal.push_delivery from public,authenticated,anon;

create or replace function public.set_push_device(p_device uuid,p_subscription jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not public.journal_enabled() then return false; end if;
 if p_subscription is null then
   delete from journal.push_devices where user_id=u and id=p_device;
   return true;
 end if;
 if length(p_subscription::text)>4096 or p_subscription->>'endpoint' !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com)/'
   or not (p_subscription->'keys' ?& array['p256dh','auth']) then return false; end if;
 delete from journal.push_devices where id=p_device and user_id=u;
 insert into journal.push_devices values(p_device,u,p_subscription->>'endpoint',p_subscription->'keys');
 return true;
end $$;
create or replace function public.defer_push(p_device uuid,p_habit uuid,p_skip boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if not exists(select from journal.push_devices where id=p_device and user_id=u) then return false; end if;
 insert into journal.push_delivery(device,user_id,habit_id,day,resume_at)
 values(p_device,u,p_habit,journal.day_for(u),now()+case when p_skip then interval '2 days' else interval '10 minutes' end)
 on conflict(device,habit_id,day) do update set resume_at=excluded.resume_at,sent_at=null;
 return true;
end $$;
revoke all on function public.set_push_device(uuid,jsonb),public.defer_push(uuid,uuid,boolean) from public,anon;
grant execute on function public.set_push_device(uuid,jsonb),public.defer_push(uuid,uuid,boolean) to authenticated;

-- A server-only scheduler claims each due delivery once, directly before sending.
create or replace function public.claim_due_push()
returns table(device_id uuid,subscription jsonb,tag text)
language sql security definer set search_path='' as $$
 with candidates as (
   select d.id,p.user_id,p.habit_id,p.reminder r,p.goals,journal.day_for(p.user_id) as day,
     now() at time zone (p.reminder->>'zone') local_time
   from journal.push_devices d join public.activity_plans p using(user_id)
   join public.habits h on (h.user_id,h.id)=(p.user_id,p.habit_id)
   join journal.rollout ro on ro.user_id=p.user_id and ro.enabled
   where p.reminder is not null and not h.archived
 ), eligible as (
   select c.* from candidates c
   join lateral (select days_active from public.habit_versions v where v.habit_id=c.habit_id
    and v.user_id=c.user_id and v.valid_from<=c.day order by v.valid_from desc limit 1) v on true
   left join lateral (select x g from jsonb_array_elements(c.goals) x
     where (x->>'from')::date<=c.day order by x->>'from' desc limit 1) active on true
   left join lateral (select (g->>'from')::date first_day, g->>'unit' unit,
     date_trunc(case when g->>'unit'='week' then 'week' else 'month' end,c.day::timestamp)::date period_start) b on true
   left join journal.push_delivery l on (l.device,l.habit_id,l.day)=(c.id,c.habit_id,c.day)
   where l.sent_at is null and (l.resume_at is null or l.resume_at<=now())
   and extract(isodow from c.day)=any(v.days_active)
   and c.r->'days' @> jsonb_build_array(extract(isodow from c.local_time)::int)
   and to_char(c.local_time,'HH24:MI')>=c.r->>'time'
   and case when c.r->>'quietStart'<=c.r->>'quietEnd' then
     to_char(c.local_time,'HH24:MI')<c.r->>'quietStart' or to_char(c.local_time,'HH24:MI')>=c.r->>'quietEnd'
   else to_char(c.local_time,'HH24:MI')<c.r->>'quietStart' and to_char(c.local_time,'HH24:MI')>=c.r->>'quietEnd' end
   and not exists(select from public.habit_pauses p where p.user_id=c.user_id and p.habit_id=c.habit_id and c.day between p.starts_on and p.ends_on)
   and not exists(select from public.habit_logs h where h.user_id=c.user_id and h.habit_id=c.habit_id and h.date=c.day and h.status='done')
   and (b.unit is null or b.unit='day' or
     (select count(*) from public.habit_logs h
       join lateral (select days_active from public.habit_versions v where v.user_id=c.user_id and v.habit_id=c.habit_id
         and v.valid_from<=h.date order by valid_from desc limit 1) config on true
       where h.user_id=c.user_id and h.habit_id=c.habit_id and h.status='done'
         and h.date between greatest(b.first_day,b.period_start) and c.day
         and extract(isodow from h.date)=any(config.days_active)
         and not exists(select from public.habit_pauses p where p.user_id=c.user_id and p.habit_id=c.habit_id and h.date between p.starts_on and p.ends_on))
     < least((g->>'limit')::int,(g->>'target')::int+(g->>'increase')::int*
       case when b.unit='week' then (b.period_start-date_trunc('week',b.first_day::timestamp)::date)/7
       else (extract(year from c.day)-extract(year from b.first_day))*12+extract(month from c.day)-extract(month from b.first_day) end))
   limit 100
 ), sent as (
   insert into journal.push_delivery(device,user_id,habit_id,day,sent_at)
     select id,user_id,habit_id,day,now() from eligible
     on conflict(device,habit_id,day) do update set sent_at=now()
       where push_delivery.sent_at is null and push_delivery.resume_at<=now()
     returning device,habit_id,day
 )
 select d.id,jsonb_build_object('endpoint',d.endpoint,'keys',d.keys),s.habit_id::text||':'||s.day::text
 from sent s join journal.push_devices d on d.id=s.device
$$;
revoke all on function public.claim_due_push() from public,anon,authenticated;
grant execute on function public.claim_due_push() to service_role;
