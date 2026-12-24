alter table public.profiles add column if not exists preferences jsonb not null default '{}'::jsonb;

-- Merge in the database so unrelated profile settings survive concurrent updates.
create or replace function public.save_personal_preferences(p_settings jsonb)
returns boolean language sql security invoker set search_path = '' as $fn$
  with changed as (
    update public.profiles
       set preferences = preferences || p_settings
     where id = (select auth.uid())
       and jsonb_typeof(p_settings) = 'object'
       and p_settings - array['home','templates','singlesFirst','shortcuts','celebrate','suggest'] = '{}'::jsonb
    returning id
  )
  select exists(select from changed)
$fn$;
revoke all on function public.save_personal_preferences(jsonb) from public, anon;
grant execute on function public.save_personal_preferences(jsonb) to authenticated;

create table if not exists public.daily_notes (
 user_id uuid not null references auth.users(id) on delete cascade,
 day date not null,
 body text not null check (length(btrim(body)) between 1 and 2000),
 revision uuid not null default gen_random_uuid(),
 primary key(user_id,day)
);
alter table public.daily_notes enable row level security;
revoke all on public.daily_notes from public,anon,authenticated;
grant select,insert,update,delete on public.daily_notes to authenticated;
drop policy if exists own_notes on public.daily_notes;
create policy own_notes on public.daily_notes to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
