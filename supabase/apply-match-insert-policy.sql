-- Historical patch superseded by apply-match-uniqueness-and-rpc-only.sql.
-- Match creation now goes through public.accept_connection_request(uuid).

drop policy if exists "matched users can create matches" on public.matches;
revoke insert on public.matches from authenticated;
grant select on public.matches to authenticated;
