-- Schedules are optional. Earlier journal clients ignore the extra keys.
create table if not exists public.activity_plans (
  user_id uuid not null, habit_id uuid not null,
  goals jsonb not null default '[]', instructions text not null default '',
  rest_seconds int not null default 0 check(rest_seconds between 0 and 3600),
  reminder jsonb, primary key(user_id,habit_id),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
create table if not exists public.guided_sessions (
  user_id uuid not null, id uuid not null, habit_id uuid not null,
  day date not null, elapsed_ms bigint not null check(elapsed_ms between 0 and 31536000000),
  primary key(user_id,id),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
alter table public.chains add column if not exists pauses jsonb not null default '[]';
do $$
declare t text;
begin
  foreach t in array array['activity_plans','guided_sessions'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('drop policy if exists read_own on public.%I',t);
    execute format('create policy read_own on public.%I for select to authenticated using (user_id=(select auth.uid()))',t);
  end loop;
end $$;

create or replace function public.configure_activity(p_id uuid,p_chain boolean,p_data jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid(); a date; b date; g jsonb:=p_data->'goal'; r jsonb:=nullif(p_data->'reminder','null'); history jsonb;
begin
  if u is null or not public.journal_enabled() then raise exception 'inactive'; end if;
  a:=(p_data->>'from')::date; b:=(p_data->>'to')::date;
  if (a is null)<>(b is null) or b<a then raise exception 'invalid dates'; end if;
  if p_chain then
    if a is null then raise exception 'missing pause'; end if;
    update public.chains set pauses=coalesce((select jsonb_agg(x) from jsonb_array_elements(pauses) x where x->>'starts_on'<>a::text),'[]')
      ||jsonb_build_array(jsonb_build_object('starts_on',a,'ends_on',b))
      where user_id=u and id=p_id and valid_until is null;
    if not found then raise exception 'unknown routine'; end if;
    return true;
  end if;
  perform 1 from public.habits where user_id=u and id=p_id and not archived for update;
  if not found then raise exception 'unknown habit'; end if;
  if a is not null then
    insert into public.habit_pauses values(u,p_id,a,b)
      on conflict(user_id,habit_id,starts_on) do update set ends_on=excluded.ends_on;
  end if;
  select goals into history from public.activity_plans where user_id=u and habit_id=p_id;
  history:=coalesce(history,'[]');
  if g is not null and g <> 'null' then
    if not (g ?& array['from','unit','target','increase','limit']) or (g->>'from')::date is null or g->>'unit' not in ('day','week','month')
      or (g->>'target')::int not between 1 and 31 or (g->>'increase')::int not between 0 and 30
      or (g->>'limit')::int not between (g->>'target')::int and (case when g->>'unit'='week' then 7 else 31 end)
      then raise exception 'invalid goal'; end if;
    select coalesce(jsonb_agg(x),'[]') into history from jsonb_array_elements(history) x where x->>'from'<>g->>'from';
    history:=history||jsonb_build_array(g);
  end if;
  if r is not null and (not (r ?& array['zone','days','time','quietStart','quietEnd'])
     or jsonb_typeof(r->'days')<>'array' or jsonb_array_length(r->'days') not between 1 and 7
     or exists(select from jsonb_array_elements_text(r->'days') x where x !~ '^[1-7]$')
     or exists(select from unnest(array[r->>'time',r->>'quietStart',r->>'quietEnd']) x
        where x is null or x !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')) then raise exception 'invalid reminder'; end if;
  if length(p_data->>'instructions')>500 or (r is not null and not exists(
    select from pg_catalog.pg_timezone_names where name=r->>'zone')) then raise exception 'invalid plan'; end if;
  insert into public.activity_plans(user_id,habit_id,goals,instructions,rest_seconds,reminder)
  values(u,p_id,history,coalesce(p_data->>'instructions',''),coalesce((p_data->>'rest')::int,0),r)
  on conflict(user_id,habit_id) do update set goals=excluded.goals,instructions=excluded.instructions,
    rest_seconds=excluded.rest_seconds,reminder=excluded.reminder;
  return true;
end $$;

create or replace function public.finish_session(p_id uuid,p_habit uuid,p_day date,p_ms bigint)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
  if u is null or not public.journal_enabled() or p_day>journal.day_for(u)
    or not exists(select from public.habits where user_id=u and id=p_habit and not archived)
    or not exists(select from public.habit_versions where user_id=u and habit_id=p_habit and valid_from<=p_day)
    or exists(select from public.habit_pauses where user_id=u and habit_id=p_habit and p_day between starts_on and ends_on)
    then raise exception 'invalid session'; end if;
  insert into public.guided_sessions values(u,p_id,p_habit,p_day,p_ms) on conflict do nothing;
  return exists(select from public.guided_sessions where user_id=u and id=p_id and habit_id=p_habit and day=p_day and elapsed_ms=p_ms);
end $$;
revoke all on function public.configure_activity(uuid,boolean,jsonb),public.finish_session(uuid,uuid,date,bigint) from public,anon;
grant execute on function public.configure_activity(uuid,boolean,jsonb),public.finish_session(uuid,uuid,date,bigint) to authenticated;

create or replace function public.journal_model() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when public.journal_enabled() then jsonb_build_object(
    'zone',(select time_zone from public.profiles where id=auth.uid()),
    'plans',coalesce((select jsonb_agg(to_jsonb(p)) from public.activity_plans p where user_id=auth.uid()),'[]'),
    'sessions',coalesce((select jsonb_agg(to_jsonb(s)) from public.guided_sessions s where user_id=auth.uid()),'[]'),
    'versions',coalesce((select jsonb_agg(to_jsonb(v) order by valid_from desc)
      from public.habit_versions v where user_id=auth.uid()),'[]'),
    'chains',coalesce((select jsonb_agg(to_jsonb(c) order by sort_order,id)
      from public.chains c where user_id=auth.uid()),'[]'),
    'steps',coalesce((select jsonb_agg(to_jsonb(s) order by position)
      from public.chain_habits s where user_id=auth.uid()),'[]'),
    'pauses',coalesce((select jsonb_agg(to_jsonb(p)) from public.habit_pauses p where user_id=auth.uid()),'[]'),
    'resets',coalesce((select jsonb_agg(to_jsonb(r)) from public.streak_resets r where user_id=auth.uid()),'[]')
  ) end
$$;
revoke all on function public.journal_model() from public, anon;
grant execute on function public.journal_model() to authenticated;
