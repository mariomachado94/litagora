create or replace function public.remove_match(p_match_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  removed_match_id uuid;
begin
  delete from public.matches
  where id = p_match_id
    and (user_a_id = auth.uid() or user_b_id = auth.uid())
  returning id into removed_match_id;

  if removed_match_id is null then
    raise exception 'Match not found or not removable.';
  end if;
end;
$$;

revoke all on function public.remove_match(uuid) from public;
grant execute on function public.remove_match(uuid) to authenticated;
