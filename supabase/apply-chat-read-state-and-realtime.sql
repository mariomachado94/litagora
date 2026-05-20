create index if not exists messages_match_id_created_at_idx
  on public.messages (match_id, created_at desc);

create table if not exists public.chat_read_states (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

alter table public.chat_read_states enable row level security;

drop function if exists public.mark_match_read(uuid);
drop function if exists public.mark_match_read(uuid, timestamptz);

create or replace function public.mark_match_read_through(p_match_id uuid, p_read_through timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  read_through timestamptz;
begin
  if not exists (
    select 1
    from public.matches
    where id = p_match_id
      and (user_a_id = auth.uid() or user_b_id = auth.uid())
  ) then
    raise exception 'Match not found.';
  end if;

  if p_read_through is null then
    return;
  end if;

  select max(created_at)
    into read_through
    from public.messages
    where match_id = p_match_id
      and created_at <= p_read_through;

  if read_through is null then
    return;
  end if;

  insert into public.chat_read_states (match_id, user_id, last_read_at, updated_at)
    values (p_match_id, auth.uid(), read_through, now())
    on conflict (match_id, user_id) do update
      set last_read_at = greatest(public.chat_read_states.last_read_at, excluded.last_read_at),
          updated_at = now();
end;
$$;

create or replace function public.count_unread_messages()
returns integer
language sql
stable
set search_path = public
as $$
  select coalesce(sum(chat_counts.unread_count), 0)::integer
  from (
    select count(messages.id) as unread_count
    from public.matches
    left join public.chat_read_states
      on chat_read_states.match_id = matches.id
      and chat_read_states.user_id = auth.uid()
    join public.messages
      on messages.match_id = matches.id
      and messages.sender_id <> auth.uid()
      and messages.created_at > coalesce(chat_read_states.last_read_at, '-infinity'::timestamptz)
    where matches.user_a_id = auth.uid()
       or matches.user_b_id = auth.uid()
    group by matches.id
  ) chat_counts;
$$;

create or replace function public.list_user_chats()
returns table (
  id uuid,
  user_a_id uuid,
  user_b_id uuid,
  origin_book_id uuid,
  created_at timestamptz,
  latest_activity_at timestamptz,
  latest_message_id uuid,
  latest_message_sender_id uuid,
  latest_message_body text,
  latest_message_created_at timestamptz,
  unread_count integer,
  user_a_display_name text,
  user_a_age integer,
  user_a_bio text,
  user_a_photo_url text,
  user_b_display_name text,
  user_b_age integer,
  user_b_bio text,
  user_b_photo_url text,
  book_external_source text,
  book_external_id text,
  book_title text,
  book_author text,
  book_cover_url text
)
language sql
stable
set search_path = public
as $$
  select
    matches.id,
    matches.user_a_id,
    matches.user_b_id,
    matches.origin_book_id,
    matches.created_at,
    coalesce(latest_message.created_at, matches.created_at) as latest_activity_at,
    latest_message.id as latest_message_id,
    latest_message.sender_id as latest_message_sender_id,
    latest_message.body as latest_message_body,
    latest_message.created_at as latest_message_created_at,
    coalesce(unread_messages.unread_count, 0)::integer as unread_count,
    user_a.display_name as user_a_display_name,
    user_a.age as user_a_age,
    user_a.bio as user_a_bio,
    user_a.photo_url as user_a_photo_url,
    user_b.display_name as user_b_display_name,
    user_b.age as user_b_age,
    user_b.bio as user_b_bio,
    user_b.photo_url as user_b_photo_url,
    books.external_source as book_external_source,
    books.external_id as book_external_id,
    books.title as book_title,
    books.author as book_author,
    books.cover_url as book_cover_url
  from public.matches
  join public.profiles user_a on user_a.id = matches.user_a_id
  join public.profiles user_b on user_b.id = matches.user_b_id
  left join public.books on books.id = matches.origin_book_id
  left join public.chat_read_states
    on chat_read_states.match_id = matches.id
    and chat_read_states.user_id = auth.uid()
  left join lateral (
    select messages.id, messages.sender_id, messages.body, messages.created_at
    from public.messages
    where messages.match_id = matches.id
    order by messages.created_at desc, messages.id desc
    limit 1
  ) latest_message on true
  left join lateral (
    select count(*) as unread_count
    from public.messages
    where messages.match_id = matches.id
      and messages.sender_id <> auth.uid()
      and messages.created_at > coalesce(chat_read_states.last_read_at, '-infinity'::timestamptz)
  ) unread_messages on true
  where matches.user_a_id = auth.uid()
     or matches.user_b_id = auth.uid()
  order by coalesce(latest_message.created_at, matches.created_at) desc, matches.created_at desc;
$$;

drop policy if exists "matched users can read their chat read state" on public.chat_read_states;
create policy "matched users can read their chat read state"
  on public.chat_read_states for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.matches
      where matches.id = chat_read_states.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

drop policy if exists "matched users can create their chat read state" on public.chat_read_states;
create policy "matched users can create their chat read state"
  on public.chat_read_states for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.matches
      where matches.id = chat_read_states.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

drop policy if exists "matched users can update their chat read state" on public.chat_read_states;
create policy "matched users can update their chat read state"
  on public.chat_read_states for update
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1
      from public.matches
      where matches.id = chat_read_states.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.matches
      where matches.id = chat_read_states.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

grant select, insert, update on public.chat_read_states to authenticated;

revoke all on function public.mark_match_read_through(uuid, timestamptz) from public;
grant execute on function public.mark_match_read_through(uuid, timestamptz) to authenticated;

revoke all on function public.count_unread_messages() from public;
grant execute on function public.count_unread_messages() to authenticated;

revoke all on function public.list_user_chats() from public;
grant execute on function public.list_user_chats() to authenticated;

do $$
begin
  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  )
  and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    alter publication supabase_realtime add table public.messages;
  end if;

  if exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  )
  and not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'connection_requests'
  ) then
    alter publication supabase_realtime add table public.connection_requests;
  end if;
end;
$$;
