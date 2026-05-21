grant usage on schema public to service_role;

grant select on public.profiles to service_role;
grant select on public.matches to service_role;
grant select on public.messages to service_role;
grant select, update on public.push_tokens to service_role;
