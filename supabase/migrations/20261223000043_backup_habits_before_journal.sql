create schema if not exists journal;
revoke all on schema journal from public,anon,authenticated;
create table if not exists journal.pre_phase3 (
 owner_id uuid primary key references auth.users on delete cascade,
 captured_at timestamptz not null default now(), profile jsonb, categories jsonb, habits jsonb, logs jsonb
);
alter table journal.pre_phase3 enable row level security;
revoke all on journal.pre_phase3 from public,anon,authenticated;
insert into journal.pre_phase3(owner_id,profile,categories,habits,logs)
select p.id,to_jsonb(p),(select jsonb_agg(to_jsonb(c) order by id) from public.habit_categories c where user_id=p.id),
(select jsonb_agg(to_jsonb(h) order by id) from public.habits h where user_id=p.id),
(select jsonb_agg(to_jsonb(l) order by id) from public.habit_logs l where user_id=p.id) from public.profiles p on conflict do nothing;
