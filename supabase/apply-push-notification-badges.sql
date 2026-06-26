create or replace function public.count_badge_items_for_user(p_user_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select (
    (
      select count(*)
      from public.connection_requests
      where to_user_id = p_user_id
        and status = 'pending'
    )
    +
    (
      select count(*)
      from public.messages
      join public.matches
        on matches.id = messages.match_id
      left join public.chat_read_states
        on chat_read_states.match_id = matches.id
        and chat_read_states.user_id = p_user_id
      where (matches.user_a_id = p_user_id or matches.user_b_id = p_user_id)
        and messages.sender_id <> p_user_id
        and messages.created_at > coalesce(chat_read_states.last_read_at, '-infinity'::timestamptz)
    )
  )::integer;
$$;

revoke all on function public.count_badge_items_for_user(uuid) from public;
grant execute on function public.count_badge_items_for_user(uuid) to service_role;
