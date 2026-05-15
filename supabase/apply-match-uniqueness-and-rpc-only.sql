drop policy if exists "matched users can create matches" on public.matches;
revoke insert on public.matches from authenticated;

create temp table match_pair_canonicalization on commit drop as
with canonical_matches as (
  select
    id,
    created_at,
    least(user_a_id, user_b_id) as canonical_user_a_id,
    greatest(user_a_id, user_b_id) as canonical_user_b_id
  from public.matches
)
  select
    id,
    canonical_user_a_id,
    canonical_user_b_id,
    first_value(id) over (
      partition by canonical_user_a_id, canonical_user_b_id
      order by created_at asc, id asc
    ) as canonical_match_id,
    row_number() over (
      partition by canonical_user_a_id, canonical_user_b_id
      order by created_at asc, id asc
    ) as pair_rank
  from canonical_matches;

update public.messages
  set match_id = match_pair_canonicalization.canonical_match_id
  from match_pair_canonicalization
  where messages.match_id = match_pair_canonicalization.id
    and match_pair_canonicalization.pair_rank > 1;

delete from public.matches
  using match_pair_canonicalization
  where matches.id = match_pair_canonicalization.id
    and match_pair_canonicalization.pair_rank > 1;

update public.matches
  set
    user_a_id = match_pair_canonicalization.canonical_user_a_id,
    user_b_id = match_pair_canonicalization.canonical_user_b_id
  from match_pair_canonicalization
  where matches.id = match_pair_canonicalization.id
    and match_pair_canonicalization.pair_rank = 1
    and (
      matches.user_a_id <> match_pair_canonicalization.canonical_user_a_id
      or matches.user_b_id <> match_pair_canonicalization.canonical_user_b_id
    );

alter table public.matches
  drop constraint if exists matches_user_a_before_user_b;

alter table public.matches
  add constraint matches_user_a_before_user_b
  check (user_a_id < user_b_id);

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
