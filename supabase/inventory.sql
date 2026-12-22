-- Operator-only, run before preparation and after reconciliation.
select user_id, count(*) as entries, min(date) as first_date, max(date) as last_date,
  count(*) filter(where status='done') as completed, sum(count) as measured,
  count(distinct (habit_id,date)) as distinct_keys
from public.habit_logs group by user_id order by user_id;

select l.user_id, l.habit_id, k.key, sum((k.value::text)::numeric) as measured
from public.habit_logs l cross join lateral jsonb_each(l.counts) k
where k.key<>'__habits_partial_v1' and jsonb_typeof(k.value)='number'
group by l.user_id,l.habit_id,k.key order by 1,2,3;

select h.user_id,h.id,h.next_habit_id,
  case when n.id is null then 'missing' when n.archived then 'archived' else 'shared' end as reason
from public.habits h left join public.habits n on n.id=h.next_habit_id and n.user_id=h.user_id
where h.next_habit_id is not null and (n.id is null or n.archived or
  (select count(*) from public.habits p where p.next_habit_id=n.id and p.user_id=h.user_id)>1)
order by 1,2;

with recursive walk as (
  select user_id,id,next_habit_id,array[id] path,false cycle from public.habits
  union all
  select w.user_id,w.id,n.next_habit_id,w.path||n.id,n.id=any(w.path)
    from walk w join public.habits n on n.user_id=w.user_id and w.next_habit_id=n.id where not w.cycle
)
select user_id,id,path from walk where cycle order by 1,2;

select l.user_id,l.id,k from public.habit_logs l
left join public.habits h on h.id=l.habit_id and h.user_id=l.user_id
cross join lateral jsonb_object_keys(l.counts) k
where k<>'__habits_partial_v1' and not exists(select from jsonb_array_elements(h.counters) c where c->>'id'=k)
order by 1,2,3;

-- Compare daily totals alongside the unaggregated key/value check in prepare.
select user_id,date,count(*) as entries,count(*) filter(where status='done') as done,sum(count) as measured
from public.habit_logs group by user_id,date order by 1,2;

select l.user_id,l.id as invalid_owner from public.habit_logs l
where not exists(select from public.habits h where h.user_id=l.user_id and h.id=l.habit_id)
order by 1,2;
