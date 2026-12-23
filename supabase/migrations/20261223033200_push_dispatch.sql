-- Only the scheduler issues a capability. The receiver can consume it once.
create table if not exists journal.dispatch_tickets (
  ticket uuid primary key default gen_random_uuid(),
  expires_at timestamptz not null default now()+interval '75 seconds'
);
alter table journal.dispatch_tickets enable row level security;
revoke all on journal.dispatch_tickets from public,anon,authenticated;

create or replace function public.consume_dispatch(p_ticket uuid)
returns table(device_id uuid,subscription jsonb,tag text)
language plpgsql security definer set search_path='' as $$
begin
  delete from journal.dispatch_tickets where ticket=p_ticket and expires_at>now();
  if not found then raise exception 'expired dispatch' using errcode='42501'; end if;
  return query select * from public.claim_due_push();
end $$;
revoke all on function public.consume_dispatch(uuid) from public,authenticated;
grant execute on function public.consume_dispatch(uuid) to anon;
