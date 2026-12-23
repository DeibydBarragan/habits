-- Preserve imported links as a fallback. Once edited, the routine owns its steps.
alter table public.chains add column if not exists managed boolean not null default false;
alter table public.habits add column if not exists trashed_at timestamptz;

-- A legacy sync must not replace an edited routine, even on a metadata change.
do $$
begin
  if to_regprocedure('journal.sync_legacy(uuid,date,boolean)') is null then
    alter function journal.sync_chains(uuid,date,boolean) rename to sync_legacy;
  end if;
end $$;
create or replace function journal.sync_chains(owner_id uuid, as_of date, initial_copy boolean)
returns void language plpgsql set search_path='' as $$
begin
  if not exists(select from journal.rollout where user_id=owner_id and enabled)
     and not exists(select from public.chains where user_id=owner_id and managed) then
    perform journal.sync_legacy(owner_id,as_of,initial_copy);
  end if;
end $$;
revoke all on function journal.sync_chains(uuid,date,boolean) from public,anon,authenticated;

create or replace function public.save_routine(p_id uuid,p_name text,p_time text,p_steps jsonb,p_disable boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  u uuid:=auth.uid(); d date:=journal.day_for(u); cid uuid:=p_id;
  step jsonb; hid uuid; members uuid[]:='{}';
begin
  if u is null or not public.journal_enabled() or d is null or p_disable is null
    then raise exception 'inactive'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text,0));
  if cid is null then
    if p_disable then raise exception 'missing routine'; end if;
    insert into public.chains(user_id,name,chain_time,valid_from,managed)
      values(u,trim(p_name),p_time,d,true) returning id into cid;
  else
    update public.chains set name=trim(p_name),chain_time=p_time,managed=true,
      valid_until=case when p_disable then d end
      where user_id=u and id=cid and valid_until is null and valid_from<=d;
    if not found then raise exception 'unknown routine'; end if;
    delete from public.chain_habits where chain_id=cid and valid_from=d and valid_until is null;
    update public.chain_habits set valid_until=d where chain_id=cid and valid_until is null;
  end if;
  if p_disable then return cid; end if;
  if p_steps is null or jsonb_array_length(p_steps) not between 1 and 100 then raise exception 'invalid steps'; end if;
  for step in select value from jsonb_array_elements(p_steps) loop
    if step ? 'id' then
      select id into hid from public.habits where id=(step->>'id')::uuid and user_id=u and not archived for update;
      if not found or hid=any(members) then raise exception 'invalid step'; end if;
    elsif jsonb_typeof(step->'name')='string' then
      insert into public.habits(user_id,name,type,color) values(u,trim(step->>'name'),'build','#0D9488') returning id into hid;
    else raise exception 'invalid step'; end if;
    members:=array_append(members,hid);
    insert into public.chain_habits(user_id,chain_id,habit_id,position,valid_from)
      values(u,cid,hid,cardinality(members),d);
  end loop;
  return cid;
end $$;
revoke all on function public.save_routine(uuid,text,text,jsonb,boolean) from public,anon;
grant execute on function public.save_routine(uuid,text,text,jsonb,boolean) to authenticated;

-- Managed steps cannot be represented by the phase 2 graph.
create or replace function journal.guard_managed() returns trigger language plpgsql set search_path='' as $$
begin
  if not new.enabled and exists(select from public.chains where user_id=new.user_id and managed) then
    raise exception 'managed routine requires journal';
  end if;
  return new;
end $$;
drop trigger if exists guard_managed on journal.rollout;
create trigger guard_managed before update of enabled on journal.rollout for each row execute function journal.guard_managed();
revoke all on function journal.guard_managed() from public,anon,authenticated;

alter table public.habits add column if not exists increment_by integer not null default 1 check(increment_by between 1 and 1000000);
alter table public.habits add column if not exists initial_day date;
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
    if tg_op='INSERT' and new.initial_day is not null then
      if new.initial_day>d or new.initial_day<date '1900-01-01' then raise exception 'invalid start'; end if;
      perform journal.snapshot_habit(new,new.initial_day,false);
    else
      perform journal.snapshot_habit(new,d,false);
    end if;
    if tg_op='UPDATE' then
      update public.habit_logs set version_id=null where user_id=new.user_id and habit_id=new.id and date=d;
    end if;
  end if;
  if new.next_habit_id is not null or tg_op='UPDATE' then
    perform journal.sync_chains(new.user_id,d,false);
  end if;
  return new;
end $$;

-- Reuse the revision and receipt contract for absolute quantities.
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
  if kind in ('increment','set') then
    if kind='set' then
      if v.tracking_mode<>'count' or jsonb_typeof(p_command->'value') is distinct from 'number'
        or (p_command->>'value')::int<0 then raise exception 'invalid measurement'; end if;
      delta:=(p_command->>'value')::int;
    else
    if v.tracking_mode<>'count' or (p_command->'delta') is null or (p_command->'delta') not in ('1','-1')
      then raise exception 'invalid increment'; end if;
      select (p_command->>'delta')::int * increment_by into delta from public.habits where id=p_habit;
    end if;
    if jsonb_array_length(v.counters)>0 then
      if k is null and jsonb_array_length(v.counters)=1 then k:=v.counters->0->>'id'; end if;
      if k is null or not exists(select from jsonb_array_elements(v.counters) c where c->>'id'=k)
        then raise exception 'unknown counter'; end if;
      vals := jsonb_set(vals,array[k],to_jsonb(case when kind='set' then delta else greatest(0,coalesce((vals->>k)::int,0)+delta) end));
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
      qty:=case when kind='set' then delta else greatest(0,coalesce(qty,0)+delta) end;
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
