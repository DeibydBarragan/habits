create or replace function public.set_push_device(p_device uuid,p_subscription jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not public.journal_enabled() then return false; end if;
 if p_subscription is null then
   delete from journal.push_devices where user_id=u and id=p_device;
   return true;
 end if;
 if length(p_subscription::text)>4096 or length(p_subscription->>'endpoint')>2048 or p_subscription->>'endpoint' !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|web[.]push[.]apple[.]com|[a-z0-9][a-z0-9-]{0,62}[.]notify[.]windows[.]com)/'
   or not (p_subscription->'keys' ?& array['p256dh','auth']) then return false; end if;
 delete from journal.push_devices where id=p_device and user_id=u;
 insert into journal.push_devices values(p_device,u,p_subscription->>'endpoint',p_subscription->'keys');
 return true;
end $$;
