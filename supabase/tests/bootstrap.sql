-- Only for the disposable PostgreSQL cluster in test-db.mjs.
create role anon;
create role service_role;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
grant usage on schema auth to authenticated,anon;
alter default privileges in schema public grant select,insert,update,delete on tables to authenticated;
