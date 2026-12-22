insert into auth.users(id,email) select ('10000000-1111-4111-8111-11111111111'||i)::uuid, 'demo'||i||'@example.test'
from generate_series(1,3) i;

-- Eleven independent histories. Two heads share C, without duplicating C's log.
insert into public.habits(id,user_id,name,type,tracking_mode,target_count,created_at)
select ('20000000-1111-4111-8111-'||lpad(i::text,12,'0'))::uuid,'10000000-1111-4111-8111-111111111111',
  'Habit '||i,'build','count',5,'2024-01-01 12:00Z' from generate_series(1,11) i;
update public.habits set next_habit_id='20000000-1111-4111-8111-000000000003'
  where name in ('Habit 1','Habit 2');
update public.habits set counters='[{"id":"min","name":"Minutes","target_count":10,"unit":"m"}]',target_count=null
  where name='Habit 4';
insert into public.habit_logs(user_id,habit_id,date,status,count,counts)
  select user_id,id,date '2024-01-01'+i,'done',case when name<>'Habit 4' then 5 end,
    case when name='Habit 4' then '{"min":10}'::jsonb else '{}' end
  from public.habits cross join lateral generate_series(0,case when name='Habit 11' then 449 else 179 end) i;

-- The second account contains an unknown counter and an archived link.
insert into public.habits(id,user_id,name,type,archived,created_at)
values ('30000000-1111-4111-8111-000000000001','10000000-1111-4111-8111-111111111112','Archive','build',true,'2024-01-01T12:00Z'),
       ('30000000-1111-4111-8111-000000000002','10000000-1111-4111-8111-111111111112','Review','build',false,'2024-01-01T12:00Z'),
       ('40000000-1111-4111-8111-000000000001','10000000-1111-4111-8111-111111111113','Test','build',false,'2024-01-01T12:00Z');
update public.habits set next_habit_id='30000000-1111-4111-8111-000000000001' where name='Review';
insert into public.habit_logs(user_id,habit_id,date,status,counts)
select user_id,id,'2024-01-03','missed','{"old":7}' from public.habits where name='Review';
