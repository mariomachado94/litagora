drop function if exists public.list_user_chats();

create function public.list_user_chats()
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
  user_a_email text,
  user_a_age integer,
  user_a_bio text,
  user_a_photo_url text,
  user_b_display_name text,
  user_b_email text,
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
security definer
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
    auth_user_a.email as user_a_email,
    user_a.age as user_a_age,
    user_a.bio as user_a_bio,
    user_a.photo_url as user_a_photo_url,
    user_b.display_name as user_b_display_name,
    auth_user_b.email as user_b_email,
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
  join auth.users auth_user_a on auth_user_a.id = matches.user_a_id
  join public.profiles user_b on user_b.id = matches.user_b_id
  join auth.users auth_user_b on auth_user_b.id = matches.user_b_id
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

create or replace function public.search_profiles(p_query text)
returns table (
  profile_id uuid,
  display_name text,
  email text,
  age integer,
  bio text,
  photo_url text,
  location_enabled boolean,
  active_book_id uuid,
  active_book_status text,
  active_book_note text,
  book_external_source text,
  book_external_id text,
  book_title text,
  book_author text,
  book_cover_url text
)
language sql
security definer
stable
set search_path = public
as $$
  with normalized_query as (
    select lower(btrim(p_query)) as value
  )
  select
    profiles.id as profile_id,
    profiles.display_name,
    case
      when lower(auth_users.email) = normalized_query.value then auth_users.email
      else null
    end as email,
    profiles.age,
    profiles.bio,
    profiles.photo_url,
    profiles.location_enabled,
    user_book_profiles.active_book_id,
    user_book_profiles.active_book_status,
    user_book_profiles.active_book_note,
    books.external_source as book_external_source,
    books.external_id as book_external_id,
    books.title as book_title,
    books.author as book_author,
    books.cover_url as book_cover_url
  from public.profiles
  join auth.users auth_users on auth_users.id = profiles.id
  cross join normalized_query
  left join public.user_book_profiles on user_book_profiles.user_id = profiles.id
  left join public.books on books.id = user_book_profiles.active_book_id
  where profiles.id <> auth.uid()
    and length(normalized_query.value) >= 2
    and (
      lower(profiles.display_name) like '%' || normalized_query.value || '%'
      or lower(auth_users.email) = normalized_query.value
    )
  order by
    case when lower(auth_users.email) = normalized_query.value then 0 else 1 end,
    profiles.display_name asc
  limit 50;
$$;

revoke all on function public.list_user_chats() from public;
grant execute on function public.list_user_chats() to authenticated;
revoke all on function public.search_profiles(text) from public;
grant execute on function public.search_profiles(text) to authenticated;
