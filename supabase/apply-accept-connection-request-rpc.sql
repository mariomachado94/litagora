create or replace function public.accept_connection_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  accepted_request public.connection_requests%rowtype;
  next_match_id uuid;
begin
  select *
    into accepted_request
    from public.connection_requests
    where id = p_request_id
      and to_user_id = auth.uid()
      and status = 'pending'
    for update;

  if not found then
    raise exception 'Request is no longer pending.';
  end if;

  update public.connection_requests
    set status = 'accepted',
        responded_at = now()
    where id = accepted_request.id;

  insert into public.matches (user_a_id, user_b_id, origin_book_id)
    values (
      least(accepted_request.from_user_id, accepted_request.to_user_id),
      greatest(accepted_request.from_user_id, accepted_request.to_user_id),
      accepted_request.anchor_book_id
    )
    on conflict (user_a_id, user_b_id) do update
      set origin_book_id = coalesce(public.matches.origin_book_id, excluded.origin_book_id)
    returning id into next_match_id;

  if nullif(trim(accepted_request.intro_message), '') is not null then
    insert into public.messages (match_id, sender_id, body, created_at)
      values (
        next_match_id,
        accepted_request.from_user_id,
        trim(accepted_request.intro_message),
        accepted_request.created_at
      );
  end if;

  return next_match_id;
end;
$$;

revoke all on function public.accept_connection_request(uuid) from public;
grant execute on function public.accept_connection_request(uuid) to authenticated;
