-- Additive upgrade of schema.sql. No account is switched by installing it.
-- Run journal.prepare(owner, iana_zone) and journal.activate(owner, true) separately.
create schema if not exists journal;
revoke all on schema journal from public, anon, authenticated;

alter table public.profiles add column if not exists time_zone text;
alter table public.profiles add column if not exists preferences jsonb not null default '{}';
alter table public.habit_logs add column if not exists revision uuid not null default gen_random_uuid();
alter table public.habit_logs add column if not exists version_id uuid;

-- A zero maximum is meaningful for avoidance. Keep build targets positive.
alter table public.habits drop constraint if exists habits_target_count_check;
alter table public.habits add constraint habits_target_count_check
  check (target_count is null or target_count > 0 or (type='avoid' and target_count=0));
create index if not exists logs_calendar on public.habit_logs(user_id,date,habit_id);

create unique index if not exists categories_owner_key on public.habit_categories(user_id,id);
create unique index if not exists habits_owner_key on public.habits(user_id,id);
create unique index if not exists logs_owner_key on public.habit_logs(user_id,habit_id,id);

create table if not exists journal.rollout (
  user_id uuid primary key references auth.users on delete cascade,
  enabled boolean not null default false
);
create table if not exists journal.issues (
  user_id uuid references auth.users on delete cascade,
  kind text, source_id uuid, details jsonb not null,
  primary key(user_id,kind,source_id)
);
create table if not exists public.habit_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null, habit_id uuid not null,
  valid_from date not null, estimated boolean not null,
  type text not null check(type in ('avoid','build')),
  days_active smallint[] not null,
  tracking_mode text not null check(tracking_mode in ('count','check')),
  target_count integer check(target_count > 0 or (type='avoid' and target_count=0)),
  unit text, counters jsonb not null,
  unique(user_id,habit_id,id), unique(user_id,habit_id,valid_from),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
-- Each version lasts until the next valid_from (exclusive). Original counter
-- IDs stay stable across versions even when a unit or target changes.
create table if not exists public.habit_counters (
  user_id uuid not null, habit_id uuid not null, version_id uuid not null,
  counter_id text not null, name text not null, unit text, target_count integer not null check(target_count >= 0),
  primary key(user_id,habit_id,version_id,counter_id),
  foreign key(user_id,habit_id,version_id) references public.habit_versions(user_id,habit_id,id) on delete cascade
);
create table if not exists public.counter_logs (
  user_id uuid not null, habit_id uuid not null, log_id uuid not null, version_id uuid not null,
  counter_id text not null, value integer not null check(value >= 0),
  primary key(user_id,habit_id,log_id,counter_id),
  foreign key(user_id,habit_id,log_id) references public.habit_logs(user_id,habit_id,id) on delete cascade,
  foreign key(user_id,habit_id,version_id,counter_id)
    references public.habit_counters(user_id,habit_id,version_id,counter_id) on delete cascade
);
create table if not exists public.chains (
  id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users on delete cascade,
  source_head uuid, name text not null check(length(trim(name)) between 1 and 100),
  chain_time text check(chain_time in ('morning','afternoon','night','anytime') or chain_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  valid_from date not null, valid_until date, estimated boolean not null default false,
  sort_order integer not null default 0, check(valid_until >= valid_from),
  unique(user_id,id), unique(user_id,source_head),
  foreign key(user_id,source_head) references public.habits(user_id,id) on delete cascade
);
create table if not exists public.chain_habits (
  user_id uuid not null, chain_id uuid not null, habit_id uuid not null,
  position integer not null check(position > 0),
  valid_from date not null, valid_until date, check(valid_until > valid_from),
  primary key(user_id,chain_id,valid_from,position),
  unique(user_id,chain_id,valid_from,habit_id),
  foreign key(user_id,chain_id) references public.chains(user_id,id) on delete cascade,
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
create unique index if not exists current_chain_position on public.chain_habits(user_id,chain_id,position) where valid_until is null;
create table if not exists public.habit_pauses (
  user_id uuid not null, habit_id uuid not null, starts_on date not null, ends_on date not null,
  primary key(user_id,habit_id,starts_on), check(ends_on >= starts_on),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
create table if not exists public.streak_resets (
  user_id uuid not null, habit_id uuid not null, reset_on date not null,
  primary key(user_id,habit_id,reset_on),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
create table if not exists public.log_operations (
  user_id uuid not null, operation_id uuid not null, habit_id uuid not null, date date not null,
  sequence_id bigint generated always as identity, command jsonb not null, expected uuid, result jsonb not null,
  primary key(user_id,operation_id),
  foreign key(user_id,habit_id) references public.habits(user_id,id) on delete cascade
);
create index if not exists log_ops_history on public.log_operations(user_id,habit_id,date,sequence_id desc);

-- Existing anomalies stay visible to the inventory. NOT VALID still checks
-- every new relation immediately, including requests outside Server Actions.
do $$
declare t text;
begin
  if not exists (select from pg_constraint where conrelid='public.habits'::regclass and conname='owner_category') then
    alter table public.habits add constraint owner_category foreign key(user_id,category_id)
      references public.habit_categories(user_id,id) on delete set null (category_id) not valid;
    alter table public.habits add constraint owner_next foreign key(user_id,next_habit_id)
      references public.habits(user_id,id) on delete set null (next_habit_id) not valid;
    alter table public.habit_logs add constraint owner_habit foreign key(user_id,habit_id)
      references public.habits(user_id,id) on delete cascade not valid;
    alter table public.habit_logs add constraint owner_version foreign key(user_id,habit_id,version_id)
      references public.habit_versions(user_id,habit_id,id) not valid;
  end if;
  foreach t in array array['habit_versions','habit_counters','counter_logs','chains','chain_habits','habit_pauses','streak_resets','log_operations'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon, authenticated, public',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('drop policy if exists owner_read on public.%I',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (user_id=(select auth.uid()))',t);
  end loop;
end $$;
alter table journal.issues enable row level security;
alter table journal.rollout enable row level security;

create or replace function public.journal_enabled() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select from journal.rollout where user_id = auth.uid() and enabled)
$$;
revoke all on function public.journal_enabled() from public, anon;
grant execute on function public.journal_enabled() to authenticated;
-- While enabled only the authenticated RPC may write. A stale phase-2 client
-- cannot bypass the compare-and-swap or erase the account's history.
drop policy if exists journal_insert on public.habit_logs;
drop policy if exists journal_update on public.habit_logs;
drop policy if exists journal_delete on public.habit_logs;
create policy journal_insert on public.habit_logs as restrictive for insert to authenticated
  with check (not (select public.journal_enabled()));
create policy journal_update on public.habit_logs as restrictive for update to authenticated
  using (not (select public.journal_enabled())) with check (not (select public.journal_enabled()));
create policy journal_delete on public.habit_logs as restrictive for delete to authenticated
  using (not (select public.journal_enabled()));

-- All step editors serialize on the routine. Periods are half-open.
create or replace function journal.check_step() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform 1 from public.chains where id=new.chain_id for update;
  if exists(select from public.chain_habits s where s.chain_id=new.chain_id and
    (s.position=new.position or s.habit_id=new.habit_id) and
    daterange(s.valid_from,s.valid_until,'[)') && daterange(new.valid_from,new.valid_until,'[)') and
    (tg_op='INSERT' or (s.chain_id,s.valid_from,s.position) is distinct from (old.chain_id,old.valid_from,old.position)))
    then raise exception 'overlapping steps'; end if;
  return new;
end $$;
drop trigger if exists validate_step on public.chain_habits;
create trigger validate_step before insert or update on public.chain_habits
  for each row execute function journal.check_step();

create or replace function journal.day_for(owner_id uuid) returns date
language sql stable set search_path = '' as $$
  select (now() at time zone p.time_zone)::date from public.profiles p
    join journal.rollout r on r.user_id=p.id where p.id=owner_id
$$;

create or replace function journal.check_profile() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.time_zone is not null and not exists(select from pg_timezone_names where name=new.time_zone))
    or jsonb_typeof(new.preferences)<>'object'
    or (tg_op='UPDATE' and new.name is distinct from old.name and length(trim(new.name)) not between 1 and 80)
    or (tg_op='UPDATE' and old.time_zone is not null and new.time_zone is null)
    then raise exception 'invalid profile'; end if;
  return new;
end $$;
drop trigger if exists validate_profile on public.profiles;
create trigger validate_profile before insert or update of name,time_zone,preferences
  on public.profiles for each row execute function journal.check_profile();

create or replace function journal.check_habit() returns trigger
language plpgsql set search_path = '' as $$
declare items jsonb := coalesce(new.counters,'[]'); c jsonb;
begin
  if length(trim(new.name)) not between 1 and 80 or new.created_at is null
    or cardinality(new.days_active) not between 1 and 7
    or cardinality(new.days_active) <> (select count(distinct d) from unnest(new.days_active) d where d between 1 and 7)
    or length(new.unit)>20 or length(new.chain_name)>80
    or (new.chain_time not in ('morning','afternoon','night','anytime') and new.chain_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
    or jsonb_typeof(items)<>'array' then raise exception 'invalid habit'; end if;
  if new.tracking_mode='count' and items='[]' and new.target_count is null then raise exception 'missing goal'; end if;
  if jsonb_array_length(items) <> (select count(distinct value->>'id') from jsonb_array_elements(items)) then
    raise exception 'duplicate or missing counter id';
  end if;
  for c in select * from jsonb_array_elements(items) loop
    if jsonb_typeof(c->'id') is distinct from 'string' or length(trim(c->>'id')) not between 1 and 120
      or c->>'id' in ('__habits_partial_v1','__proto__','constructor','prototype')
      or jsonb_typeof(c->'name') is distinct from 'string' or length(trim(c->>'name')) not between 1 and 60
      or length(c->>'unit')>20 or jsonb_typeof(c->'target_count') is distinct from 'number'
      or (c->>'target_count')::int < (case when new.type='avoid' then 0 else 1 end) then raise exception 'invalid counter'; end if;
  end loop;
  return new;
end $$;
drop trigger if exists validate_habit on public.habits;
create trigger validate_habit before insert or update of name,type,created_at,days_active,tracking_mode,counters,unit,target_count,chain_name,chain_time
  on public.habits for each row execute function journal.check_habit();

create or replace function journal.snapshot_habit(h public.habits, since date, inferred boolean) returns void
language plpgsql set search_path = '' as $$
declare vid uuid;
begin
  insert into public.habit_versions(user_id,habit_id,valid_from,estimated,type,days_active,tracking_mode,target_count,unit,counters)
  values(h.user_id,h.id,since,inferred,h.type,h.days_active,h.tracking_mode,h.target_count,h.unit,coalesce(h.counters,'[]'))
  on conflict(user_id,habit_id,valid_from) do update set
    estimated=excluded.estimated,type=excluded.type,days_active=excluded.days_active,tracking_mode=excluded.tracking_mode,
    target_count=excluded.target_count,unit=excluded.unit,counters=excluded.counters
  returning id into vid;
  insert into public.habit_counters(user_id,habit_id,version_id,counter_id,name,unit,target_count)
    select h.user_id,h.id,vid,c->>'id',c->>'name',c->>'unit',(c->>'target_count')::int
    from jsonb_array_elements(coalesce(h.counters,'[]')) c
    on conflict(user_id,habit_id,version_id,counter_id) do update set
      name=excluded.name,unit=excluded.unit,target_count=excluded.target_count;
end $$;

-- A full path is built for every head. Paths can share a suffix. Closed
-- cycles and paths to archived or missing habits never become invented steps.
create or replace function journal.sync_chains(owner_id uuid, as_of date, initial_copy boolean)
returns void language plpgsql set search_path = '' as $$
declare h record; cid uuid; since date; previous uuid[]; active_heads uuid[] := '{}';
begin
  for h in
    with recursive paths as (
      select a.id head, a.next_habit_id next_id, array[a.id] members
        from public.habits a where a.user_id=owner_id and not a.archived and a.next_habit_id is not null
        and not exists(select from public.habits b where b.user_id=owner_id and not b.archived and b.next_habit_id=a.id)
      union all
      select p.head,b.next_habit_id,p.members || b.id from paths p
        join public.habits b on b.id=p.next_id and b.user_id=owner_id and not b.archived
        where not b.id=any(p.members)
    )
    select a.*,p.members from paths p join public.habits a on a.id=p.head where p.next_id is null
  loop
    active_heads := array_append(active_heads,h.id);
    select max(v.start_day) into since from (
      select min(valid_from) start_day from public.habit_versions
      where user_id=owner_id and habit_id=any(h.members) group by habit_id
    ) v;
    if not initial_copy then since := as_of; end if;
    insert into public.chains(user_id,source_head,name,chain_time,valid_from,estimated)
      values(owner_id,h.id,coalesce(nullif(trim(h.chain_name),''),h.name || ' → ...'),h.chain_time,since,initial_copy)
    on conflict(user_id,source_head) do update set name=excluded.name,chain_time=excluded.chain_time,valid_until=null
    returning id into cid;
    select array_agg(habit_id order by position) into previous from public.chain_habits
      where chain_id=cid and valid_until is null;
    if previous is distinct from h.members then
      delete from public.chain_habits where chain_id=cid and valid_from=as_of and valid_until is null;
      update public.chain_habits set valid_until=as_of where chain_id=cid and valid_until is null;
      insert into public.chain_habits(user_id,chain_id,habit_id,position,valid_from)
        select owner_id,cid,m.id,m.pos,since from unnest(h.members) with ordinality m(id,pos);
    end if;
  end loop;
  update public.chains set valid_until=as_of where user_id=owner_id and source_head is not null
    and not source_head=any(active_heads) and valid_until is null;
  delete from public.chain_habits s using public.chains c where s.chain_id=c.id and c.user_id=owner_id
    and c.valid_until=as_of and s.valid_from=as_of;
  update public.chain_habits s set valid_until=as_of from public.chains c where s.chain_id=c.id
    and c.user_id=owner_id and c.valid_until=as_of and s.valid_until is null;
end $$;

create or replace function journal.on_habit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d date := journal.day_for(new.user_id);
begin
  if d is null then return new; end if;
  if tg_op='INSERT' or (old.type,old.days_active,old.tracking_mode,old.target_count,old.unit,old.counters)
     is distinct from (new.type,new.days_active,new.tracking_mode,new.target_count,new.unit,new.counters) then
    -- A day already measured in a different unit or counter structure cannot
    -- safely be reinterpreted. Keep its original values intact.
    if tg_op='UPDATE' and exists(select from public.habit_logs l where l.habit_id=new.id and l.date=d) and
      (old.tracking_mode,old.unit,old.counters) is distinct from (new.tracking_mode,new.unit,new.counters)
      then raise exception 'counter configuration already used today'; end if;
    perform journal.snapshot_habit(new,d,false);
    if tg_op='UPDATE' then
      update public.habit_logs set version_id=null where user_id=new.user_id and habit_id=new.id and date=d;
    end if;
  end if;
  if new.next_habit_id is not null or tg_op='UPDATE' then
    perform journal.sync_chains(new.user_id,d,false);
  end if;
  return new;
end $$;
drop trigger if exists version_habit on public.habits;
create trigger version_habit after insert or update on public.habits for each row execute function journal.on_habit();

create or replace function journal.on_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.revision := gen_random_uuid();
  select id into new.version_id from public.habit_versions where user_id=new.user_id and habit_id=new.habit_id
    and valid_from<=new.date order by valid_from desc limit 1;
  if tg_op='INSERT' or new.counts is distinct from old.counts then
    if jsonb_typeof(new.counts)<>'object' or exists(
      select from jsonb_each(new.counts) e where jsonb_typeof(e.value)<>'number'
        or e.value::text !~ '^[0-9]+$' or (e.value::text)::numeric>2147483647
        or e.key in ('__proto__','prototype','constructor')
        or (e.key='__habits_partial_v1' and (e.value<>'1' or new.status<>'missed'))
    ) then raise exception 'invalid counts'; end if;
  end if;
  return new;
end $$;

create or replace function journal.copy_counts() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.counter_logs where user_id=new.user_id and habit_id=new.habit_id and log_id=new.id;
  if new.version_id is null then return new; end if;
  insert into public.counter_logs(user_id,habit_id,log_id,version_id,counter_id,value)
    select new.user_id,new.habit_id,new.id,new.version_id,c.counter_id,(new.counts->>c.counter_id)::int
    from public.habit_counters c where c.version_id=new.version_id and new.counts ? c.counter_id
      and jsonb_typeof(new.counts->c.counter_id)='number' and (new.counts->>c.counter_id) ~ '^[0-9]+$';
  return new;
end $$;
drop trigger if exists revise_log on public.habit_logs;
create trigger revise_log before insert or update on public.habit_logs for each row execute function journal.on_log();
drop trigger if exists normalize_counts on public.habit_logs;
create trigger normalize_counts after insert or update on public.habit_logs for each row execute function journal.copy_counts();

-- Admin-only, one transaction per account. Repeating the backfill never
-- assigns today's target to a version that has already been recorded.
create or replace function journal.prepare(owner_id uuid, zone text) returns void
language plpgsql set search_path = '' as $$
declare h public.habits; d date; first_day date; first_copy boolean;
begin
  if not exists(select from pg_timezone_names where name=zone) then raise exception 'unknown zone'; end if;
  lock table public.habits, public.habit_logs in share row exclusive mode;
  create temporary table journal_baseline on commit drop as
    select id,habit_id,date,status,count,counts from public.habit_logs where user_id=owner_id;
  update public.profiles set time_zone=zone where id=owner_id and (time_zone is null or time_zone=zone);
  if not found then raise exception 'missing account or zone mismatch'; end if;
  insert into journal.rollout(user_id) values(owner_id) on conflict do nothing;
  first_copy := found;
  d := journal.day_for(owner_id);
  for h in select * from public.habits where user_id=owner_id loop
    if not exists(select from public.habit_versions where user_id=owner_id and habit_id=h.id) then
      select least((h.created_at at time zone zone)::date,min(date)) into first_day
        from public.habit_logs where user_id=owner_id and habit_id=h.id;
      if first_day is null then raise exception 'missing start date for %',h.id; end if;
      perform journal.snapshot_habit(h,first_day,true);
    end if;
  end loop;
  update public.habit_logs set version_id=null where user_id=owner_id and version_id is null;
  perform journal.sync_chains(owner_id,d,first_copy);
  if exists (
    select from pg_temp.journal_baseline b full join
      (select * from public.habit_logs where user_id=owner_id) l using(id)
    where b.id is null or l.id is null or (b.habit_id,b.date,b.status,b.count,b.counts)
      is distinct from (l.habit_id,l.date,l.status,l.count,l.counts)
  ) then raise exception 'source data changed during copy'; end if;
  drop table pg_temp.journal_baseline;

  insert into journal.issues
    select owner_id,'unresolved_link',a.id,jsonb_build_object('next',a.next_habit_id)
      from public.habits a where a.user_id=owner_id and a.next_habit_id is not null and
      not exists(select from public.chain_habits s where s.user_id=owner_id and s.habit_id=a.id and s.valid_until is null)
    on conflict do nothing;
  insert into journal.issues
    select owner_id,'unknown_counter',l.id,l.counts
    from public.habit_logs l where l.user_id=owner_id and exists(
      select from jsonb_object_keys(l.counts) k where k<>'__habits_partial_v1'
      and not exists(select from public.counter_logs c where c.log_id=l.id and c.counter_id=k))
    on conflict do nothing;
end $$;

create or replace function journal.activate(owner_id uuid, enable_new boolean) returns void
language plpgsql set search_path = '' as $$
begin
  lock table public.habits, public.habit_logs in share row exclusive mode;
  if journal.day_for(owner_id) is null then raise exception 'account not prepared'; end if;
  if enable_new and exists(select from journal.issues where user_id=owner_id) then
    raise exception 'manual review required'; end if;
  if exists(select from public.habit_logs l where l.user_id=owner_id and
    (l.version_id is null or l.version_id is distinct from (select v.id from public.habit_versions v
      where v.user_id=l.user_id and v.habit_id=l.habit_id and v.valid_from<=l.date order by valid_from desc limit 1)
      or coalesce(l.counts,'{}')-'__habits_partial_v1' is distinct from
        (select coalesce(jsonb_object_agg(cl.counter_id,cl.value),'{}') from public.counter_logs cl
          where cl.log_id=l.id and cl.version_id=l.version_id)))
    or exists(select from public.habits h where h.user_id=owner_id and
      (not exists(select from public.habit_versions v where v.habit_id=h.id and v.user_id=owner_id)
      or (h.category_id is not null and not exists(select from public.habit_categories c where c.id=h.category_id and c.user_id=owner_id))
      or (h.next_habit_id is not null and not exists(select from public.habits n where n.id=h.next_habit_id and n.user_id=owner_id))))
    then raise exception 'unreconciled records'; end if;
  if enable_new and exists(select from public.habits h where h.user_id=owner_id and not h.archived
    and h.next_habit_id is not null and not exists(
      select from public.chain_habits s join public.chain_habits n on n.chain_id=s.chain_id and n.position=s.position+1
      where s.user_id=owner_id and s.habit_id=h.id and n.habit_id=h.next_habit_id
        and s.valid_until is null and n.valid_until is null))
    then raise exception 'missing chain link'; end if;
  if exists(select from public.counter_logs cl join public.habit_logs l on cl.log_id=l.id
            where cl.user_id=owner_id and cl.version_id is distinct from l.version_id)
    then raise exception 'unreconciled counter version'; end if;
  if exists(select from public.chain_habits s join public.chain_habits t
      on t.chain_id=s.chain_id and t.valid_from>s.valid_from
        and (t.position=s.position or t.habit_id=s.habit_id)
        and (s.valid_until is null or t.valid_from<s.valid_until)
      where s.user_id=owner_id) then raise exception 'overlapping steps'; end if;
  if not enable_new and (exists(select from public.habit_versions v where v.user_id=owner_id and
      (v.target_count=0 or exists(select from jsonb_array_elements(v.counters) c where c->>'target_count'='0')))
    or exists(select from public.chains where user_id=owner_id and source_head is null)
    or exists(select from public.habit_pauses where user_id=owner_id)
    or exists(select from public.streak_resets where user_id=owner_id)
    or exists(select from public.habit_versions where user_id=owner_id group by habit_id having count(*)>1)
    or exists(select from public.chain_habits where user_id=owner_id and valid_until is not null)) then
    raise exception 'legacy reads would misrepresent history'; end if;
  update journal.rollout set enabled=enable_new where user_id=owner_id;
end $$;

-- Only the caller's model is visible. Tables are read-only to API roles.
create or replace function public.journal_model() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when public.journal_enabled() then jsonb_build_object(
    'zone',(select time_zone from public.profiles where id=auth.uid()),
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

-- Before the detailed window only successes are needed. A past unresolved
-- day and an explicit failure both break a streak. Monthly reads stay exact.
create or replace function public.journal_summary(p_before date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select case when public.journal_enabled() then coalesce(jsonb_object_agg(habit_id,entries),'{}') end
  from (
    select habit_id,jsonb_object_agg(date::text,id) entries
      from public.habit_logs where user_id=auth.uid() and date<p_before and status='done'
      group by habit_id
  ) completed
$$;
revoke all on function public.journal_summary(date) from public, anon;
grant execute on function public.journal_summary(date) to authenticated;

-- The RPC serializes an account's simultaneous commands and replays a
-- receipt only when the complete original request matches. No user id input.
create or replace function public.apply_log_command(
  p_habit uuid, p_day date, p_operation uuid, p_expected uuid, p_command jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  v public.habit_versions; before_row public.habit_logs; saved public.habit_logs;
  op public.log_operations; prior jsonb; response jsonb;
  kind text := p_command->>'kind'; k text := p_command->>'counterId'; delta int;
  qty integer; vals jsonb; decision text; item jsonb; reached boolean; exceeded boolean := false;
begin
  if owner_id is null or not public.journal_enabled() or p_operation is null or p_day is null
     or p_command is null or kind is null then raise exception 'invalid request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,0));
  select * into op from public.log_operations where user_id=owner_id and operation_id=p_operation;
  if found then
    if (op.habit_id,op.date,op.expected,op.command) is distinct from (p_habit,p_day,p_expected,p_command)
      then raise exception 'operation id reused'; end if;
    return op.result;
  end if;
  perform 1 from public.habits where id=p_habit and user_id=owner_id and not archived for update;
  if not found then raise exception 'unknown habit'; end if;
  select * into v from public.habit_versions where user_id=owner_id and habit_id=p_habit
    and valid_from<=p_day order by valid_from desc limit 1;
  if not found or journal.day_for(owner_id) is null or p_day>journal.day_for(owner_id)
    or not (extract(isodow from p_day)::int=any(v.days_active))
    or exists(select from public.habit_pauses where user_id=owner_id and habit_id=p_habit and p_day between starts_on and ends_on)
    then raise exception 'invalid day'; end if;
  select * into before_row from public.habit_logs where user_id=owner_id and habit_id=p_habit and date=p_day for update;
  if kind<>'increment' and before_row.revision is distinct from p_expected then
    return jsonb_build_object('error','conflict');
  end if;
  qty := before_row.count;
  vals := coalesce(before_row.counts,'{}') - '__habits_partial_v1';
  if kind='increment' then
    if v.tracking_mode<>'count' or (p_command->'delta') is null or (p_command->'delta') not in ('1','-1')
      then raise exception 'invalid increment'; end if;
    delta := (p_command->>'delta')::int;
    if jsonb_array_length(v.counters)>0 then
      if k is null and jsonb_array_length(v.counters)=1 then k:=v.counters->0->>'id'; end if;
      if k is null or not exists(select from jsonb_array_elements(v.counters) c where c->>'id'=k)
        then raise exception 'unknown counter'; end if;
      vals := jsonb_set(vals,array[k],to_jsonb(greatest(0,coalesce((vals->>k)::int,0)+delta)));
      reached := true;
      for item in select * from jsonb_array_elements(v.counters) loop
        k:=item->>'id';
        if not vals ? k then reached:=false;
        elsif v.type='avoid' and (vals->>k)::int > (item->>'target_count')::int then
          exceeded:=true; reached:=false;
        elsif v.type='build' and (vals->>k)::int < (item->>'target_count')::int then reached:=false;
        end if;
      end loop;
    else
      if k is not null or v.target_count is null then raise exception 'invalid target'; end if;
      qty:=greatest(0,coalesce(qty,0)+delta);
      exceeded:=v.type='avoid' and qty>v.target_count;
      reached:=case when v.type='avoid' then not exceeded else qty>=v.target_count end;
    end if;
    decision:=case when reached then 'done' else 'missed' end;
    if not reached and not exceeded then vals:=vals || '{"__habits_partial_v1":1}'; end if;
  elsif kind='mark' and p_command->>'status' in ('done','missed') then
    decision:=p_command->>'status';
  elsif kind='undo' then
    -- Never trust a client-supplied previous value. Check the latest operation
    -- as well as the row revision, including the case of an absent row.
    select * into op from public.log_operations where user_id=owner_id and habit_id=p_habit and date=p_day
      order by sequence_id desc limit 1;
    if not found or op.operation_id is distinct from (p_command->>'undoOf')::uuid
      or (op.result->'row'->>'revision')::uuid is distinct from p_expected
      then return jsonb_build_object('error','conflict'); end if;
    prior:=op.result->'previous';
    decision:=prior->>'status'; qty:=(prior->>'count')::int; vals:=nullif(prior->'counts','null'::jsonb);
  elsif kind<>'clear' then raise exception 'invalid command';
  end if;
  if decision is null then
    delete from public.habit_logs where user_id=owner_id and habit_id=p_habit and date=p_day;
  else
    insert into public.habit_logs(user_id,habit_id,date,status,count,counts)
      values(owner_id,p_habit,p_day,decision,qty,vals)
      on conflict(habit_id,date) do update set status=excluded.status,count=excluded.count,
        counts=excluded.counts,updated_at=now() where public.habit_logs.user_id=owner_id
      returning * into saved;
    if not found then raise exception 'owner mismatch'; end if;
  end if;
  response := jsonb_build_object('row',case when saved.id is not null then to_jsonb(saved) end,
    'previous',case when before_row.id is not null then to_jsonb(before_row) end);
  insert into public.log_operations(user_id,operation_id,habit_id,date,command,expected,result)
    values(owner_id,p_operation,p_habit,p_day,p_command,p_expected,response);
  return response;
end $$;
revoke all on function public.apply_log_command(uuid,date,uuid,uuid,jsonb) from public,anon;
grant execute on function public.apply_log_command(uuid,date,uuid,uuid,jsonb) to authenticated;

create or replace function public.reset_current_streaks() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.journal_enabled() then raise exception 'unavailable'; end if;
  insert into public.streak_resets(user_id,habit_id,reset_on)
    select user_id,id,journal.day_for(user_id) from public.habits
      where user_id=auth.uid() and not archived on conflict do nothing;
end $$;
revoke all on function public.reset_current_streaks() from public,anon;
grant execute on function public.reset_current_streaks() to authenticated;
revoke all on all functions in schema journal from public,anon,authenticated;
revoke all on all tables in schema journal from public,anon,authenticated;
