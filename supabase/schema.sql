create extension if not exists pgcrypto;

create type public.connection_request_status as enum ('pending', 'accepted', 'declined');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  age integer check (age >= 13 and age <= 120),
  bio text,
  photo_url text,
  location_label text,
  location_enabled boolean not null default false,
  latitude double precision,
  longitude double precision,
  radius_km integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.books (
  id uuid primary key default gen_random_uuid(),
  external_source text not null check (external_source in ('open_library', 'google_books')),
  external_id text not null,
  title text not null,
  author text,
  cover_url text,
  created_at timestamptz not null default now(),
  unique (external_source, external_id)
);

create table public.user_book_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  active_book_id uuid references public.books(id) on delete set null,
  active_book_status text not null default 'starting' check (
    active_book_status in ('starting', 'underway', 'halfway', 'final_stretch', 'finished')
  ),
  active_book_note text,
  active_book_updated_at timestamptz,
  updated_at timestamptz not null default now()
);

create index user_book_profiles_active_book_id_idx
  on public.user_book_profiles (active_book_id)
  where active_book_id is not null;

create table public.user_library_books (
  user_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  is_read boolean not null default false,
  top_shelf_position integer check (
    top_shelf_position is null or (top_shelf_position >= 1 and top_shelf_position <= 5)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

create unique index user_library_books_top_shelf_position_key
  on public.user_library_books (user_id, top_shelf_position)
  where top_shelf_position is not null;

create table public.connection_requests (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references public.profiles(id) on delete cascade,
  to_user_id uuid not null references public.profiles(id) on delete cascade,
  anchor_book_id uuid references public.books(id) on delete set null,
  intro_message text,
  status public.connection_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (from_user_id <> to_user_id)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a_id uuid not null references public.profiles(id) on delete cascade,
  user_b_id uuid not null references public.profiles(id) on delete cascade,
  origin_book_id uuid references public.books(id) on delete set null,
  created_at timestamptz not null default now(),
  check (user_a_id <> user_b_id),
  check (user_a_id < user_b_id),
  unique (user_a_id, user_b_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  message_type text not null default 'text' check (message_type in ('text', 'image', 'gif')),
  body text,
  media_path text,
  media_mime_type text,
  media_size_bytes integer check (media_size_bytes is null or media_size_bytes > 0),
  media_width integer check (media_width is null or media_width > 0),
  media_height integer check (media_height is null or media_height > 0),
  created_at timestamptz not null default now(),
  check (
    (
      message_type = 'text'
      and body is not null
      and length(trim(body)) > 0
      and media_path is null
    )
    or (
      message_type in ('image', 'gif')
      and media_path is not null
      and length(trim(media_path)) > 0
    )
  )
);

create index messages_match_id_created_at_idx
  on public.messages (match_id, created_at desc);

create table public.chat_read_states (
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (match_id, user_id)
);

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  device_id text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create index push_tokens_user_id_active_idx
  on public.push_tokens (user_id)
  where is_active;

create index push_tokens_expo_push_token_active_idx
  on public.push_tokens (expo_push_token)
  where is_active;

create table public.book_articles (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  body_markdown text not null check (length(trim(body_markdown)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (author_id, book_id)
);

create index book_articles_author_id_idx
  on public.book_articles (author_id, updated_at desc);

create table public.launch_waitlist (
  id uuid primary key default gen_random_uuid(),
  full_name text check (
    full_name is null
    or length(btrim(full_name)) between 1 and 160
  ),
  email text not null check (position('@' in email) > 1),
  launch_region text not null check (
    launch_region = 'other'
    or launch_region ~ '^[A-Z]{2}$'
  ),
  phone_type text not null check (phone_type in ('iphone', 'android')),
  planned_book_title text not null check (length(btrim(planned_book_title)) > 0),
  planned_book_author text,
  planned_book_external_source text check (
    planned_book_external_source is null
    or planned_book_external_source = 'open_library'
  ),
  planned_book_external_id text check (
    planned_book_external_id is null
    or length(btrim(planned_book_external_id)) > 0
  ),
  reading_pattern text not null check (
    reading_pattern in ('occasional', 'burst', 'steady', 'daily', 'multiple_books')
  ),
  reading_habits_notes text,
  testing_interest text check (
    testing_interest is null
    or testing_interest in ('very_interested', 'somewhat_interested', 'just_curious')
  ),
  reading_experience_gap text check (
    reading_experience_gap is null
    or reading_experience_gap in (
      'isolating',
      'display_reading_life',
      'accountability_motivation',
      'same_book_conversation',
      'other'
    )
  ),
  reading_experience_gap_other_notes text,
  notes text,
  marketing_consent_at timestamptz not null,
  source text not null default 'landing',
  created_at timestamptz not null default now()
);

create unique index launch_waitlist_email_lower_key
  on public.launch_waitlist (lower(email));

alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.user_book_profiles enable row level security;
alter table public.user_library_books enable row level security;
alter table public.connection_requests enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.chat_read_states enable row level security;
alter table public.push_tokens enable row level security;
alter table public.book_articles enable row level security;
alter table public.launch_waitlist enable row level security;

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

create or replace function public.discover_readers_for_book(p_active_book_id uuid)
returns table (
  user_id uuid,
  active_book_status text,
  active_book_note text,
  profile_id uuid,
  display_name text,
  age integer,
  bio text,
  photo_url text,
  location_enabled boolean,
  distance_km double precision,
  result_section text,
  top_books jsonb
)
language sql
stable
set search_path = public
as $$
  with viewer as (
    select
      p.location_enabled,
      p.latitude,
      p.longitude
    from public.profiles p
    where p.id = auth.uid()
  ),
  candidates as (
    select
      ubp.user_id,
      ubp.active_book_status,
      ubp.active_book_note,
      p.id as profile_id,
      p.display_name,
      p.age,
      p.bio,
      p.photo_url,
      p.location_enabled,
      p.latitude,
      p.longitude,
      viewer.location_enabled as viewer_location_enabled,
      viewer.latitude as viewer_latitude,
      viewer.longitude as viewer_longitude
    from public.user_book_profiles ubp
    join public.profiles p on p.id = ubp.user_id
    cross join viewer
    where ubp.active_book_id = p_active_book_id
      and ubp.user_id <> auth.uid()
  ),
  measured as (
    select
      candidates.*,
      case
        when candidates.viewer_location_enabled
          and candidates.viewer_latitude is not null
          and candidates.viewer_longitude is not null
          and candidates.location_enabled
          and candidates.latitude is not null
          and candidates.longitude is not null
        then 6371 * acos(
          least(
            1,
            greatest(
              -1,
              cos(radians(candidates.viewer_latitude))
              * cos(radians(candidates.latitude))
              * cos(radians(candidates.longitude) - radians(candidates.viewer_longitude))
              + sin(radians(candidates.viewer_latitude))
              * sin(radians(candidates.latitude))
            )
          )
        )
        else null
      end as distance_km
    from candidates
  )
  select
    measured.user_id,
    measured.active_book_status,
    measured.active_book_note,
    measured.profile_id,
    measured.display_name,
    measured.age,
    measured.bio,
    measured.photo_url,
    measured.location_enabled,
    measured.distance_km,
    case
      when measured.viewer_location_enabled
        and measured.viewer_latitude is not null
        and measured.viewer_longitude is not null
        and measured.distance_km is not null
      then 'nearby'
      when measured.viewer_location_enabled
        and measured.viewer_latitude is not null
        and measured.viewer_longitude is not null
      then 'location_unknown'
      else 'all'
    end as result_section,
    top_shelf.top_books
  from measured
  left join lateral (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', ulb.user_id,
          'book_id', ulb.book_id,
          'is_read', ulb.is_read,
          'top_shelf_position', ulb.top_shelf_position,
          'created_at', ulb.created_at,
          'updated_at', ulb.updated_at,
          'books', jsonb_build_object(
            'id', books.id,
            'external_source', books.external_source,
            'external_id', books.external_id,
            'title', books.title,
            'author', books.author,
            'cover_url', books.cover_url
          )
        )
        order by ulb.top_shelf_position
      ),
      '[]'::jsonb
    ) as top_books
    from public.user_library_books ulb
    join public.books on books.id = ulb.book_id
    where ulb.user_id = measured.user_id
      and ulb.top_shelf_position is not null
  ) top_shelf on true
  order by
    case
      when measured.distance_km is not null then 0
      else 1
    end,
    measured.distance_km asc nulls last,
    measured.display_name asc;
$$;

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

create or replace function public.upsert_push_token(
  p_expo_push_token text,
  p_platform text,
  p_device_id text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  next_push_token_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if nullif(trim(p_expo_push_token), '') is null then
    raise exception 'Push token is required.';
  end if;

  if p_platform not in ('ios', 'android') then
    raise exception 'Unsupported push token platform.';
  end if;

  if nullif(trim(p_device_id), '') is null then
    raise exception 'Device id is required.';
  end if;

  update public.push_tokens
    set is_active = false,
        updated_at = now()
    where expo_push_token = trim(p_expo_push_token)
      and user_id <> auth.uid();

  insert into public.push_tokens (
    user_id,
    expo_push_token,
    platform,
    device_id,
    is_active,
    updated_at,
    last_seen_at
  )
    values (
      auth.uid(),
      trim(p_expo_push_token),
      p_platform,
      trim(p_device_id),
      true,
      now(),
      now()
    )
    on conflict (user_id, device_id) do update
      set expo_push_token = excluded.expo_push_token,
          platform = excluded.platform,
          is_active = true,
          updated_at = now(),
          last_seen_at = now()
    returning id into next_push_token_id;

  update public.push_tokens
    set is_active = false,
        updated_at = now()
    where user_id = auth.uid()
      and platform = p_platform
      and id <> next_push_token_id
      and is_active;

  return next_push_token_id;
end;
$$;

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
  latest_message_type text,
  latest_message_body text,
  latest_message_media_path text,
  latest_message_media_mime_type text,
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
    latest_message.message_type as latest_message_type,
    latest_message.body as latest_message_body,
    latest_message.media_path as latest_message_media_path,
    latest_message.media_mime_type as latest_message_media_mime_type,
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
    select
      messages.id,
      messages.sender_id,
      messages.message_type,
      messages.body,
      messages.media_path,
      messages.media_mime_type,
      messages.created_at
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

create or replace function public.current_reader_counts_for_books(
  p_external_source text,
  p_external_ids text[]
)
returns table (
  external_id text,
  reader_count bigint
)
language sql
stable
set search_path = public
as $$
  select
    books.external_id,
    count(user_book_profiles.user_id)::bigint as reader_count
  from public.books
  join public.user_book_profiles
    on user_book_profiles.active_book_id = books.id
  where books.external_source = p_external_source
    and books.external_id = any(p_external_ids)
  group by books.external_id
  having count(user_book_profiles.user_id) > 0;
$$;

create policy "profiles are readable by signed-in users"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

create policy "users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "books are readable by signed-in users"
  on public.books for select
  to authenticated
  using (true);

create policy "signed-in users can create books"
  on public.books for insert
  to authenticated
  with check (true);

create policy "signed-in users can update books"
  on public.books for update
  to authenticated
  using (true)
  with check (true);

create policy "users can manage their book profile"
  on public.user_book_profiles for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "book profiles are readable by signed-in users"
  on public.user_book_profiles for select
  to authenticated
  using (true);

create or replace function public.enforce_user_library_books_limits()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  total_count integer;
  standard_count integer;
  top_shelf_count integer;
begin
  select count(*)
    into total_count
    from public.user_library_books
    where user_id = new.user_id
      and book_id <> new.book_id;

  if total_count >= 15 then
    raise exception 'Library is limited to 15 books.';
  end if;

  if new.top_shelf_position is null then
    select count(*)
      into standard_count
      from public.user_library_books
      where user_id = new.user_id
        and book_id <> new.book_id
        and top_shelf_position is null;

    if standard_count >= 10 then
      raise exception 'Library is limited to 10 non-top-shelf books.';
    end if;
  else
    select count(*)
      into top_shelf_count
      from public.user_library_books
      where user_id = new.user_id
        and book_id <> new.book_id
        and top_shelf_position is not null;

    if top_shelf_count >= 5 then
      raise exception 'Top Book Shelf is limited to 5 books.';
    end if;
  end if;

  new.updated_at = now();
  return new;
end;
$$;

create trigger enforce_user_library_books_limits
  before insert or update on public.user_library_books
  for each row execute function public.enforce_user_library_books_limits();

create or replace function public.touch_book_article_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger touch_book_article_updated_at
  before update on public.book_articles
  for each row execute function public.touch_book_article_updated_at();

create policy "users can manage their library books"
  on public.user_library_books for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "library books are readable by signed-in users"
  on public.user_library_books for select
  to authenticated
  using (true);

create policy "users can read their connection requests"
  on public.connection_requests for select
  to authenticated
  using (auth.uid() = from_user_id or auth.uid() = to_user_id);

create policy "users can send connection requests"
  on public.connection_requests for insert
  to authenticated
  with check (auth.uid() = from_user_id);

create policy "recipients can respond to connection requests"
  on public.connection_requests for update
  to authenticated
  using (auth.uid() = to_user_id)
  with check (auth.uid() = to_user_id);

create policy "matched users can read matches"
  on public.matches for select
  to authenticated
  using (auth.uid() = user_a_id or auth.uid() = user_b_id);

create policy "matched users can read messages"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1
      from public.matches
      where matches.id = messages.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

create policy "matched users can send messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and (
      media_path is null
      or media_path like match_id::text || '/' || auth.uid()::text || '/%'
    )
    and exists (
      select 1
      from public.matches
      where matches.id = messages.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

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

create policy "users can read their push tokens"
  on public.push_tokens for select
  to authenticated
  using (auth.uid() = user_id);

create policy "users can create their push tokens"
  on public.push_tokens for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "users can update their push tokens"
  on public.push_tokens for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "users can delete their push tokens"
  on public.push_tokens for delete
  to authenticated
  using (auth.uid() = user_id);

create policy "users can read visible book articles"
  on public.book_articles for select
  to authenticated
  using (
    auth.uid() = author_id
    or exists (
      select 1
      from public.user_library_books
      where user_library_books.user_id = book_articles.author_id
        and user_library_books.book_id = book_articles.book_id
    )
  );

create policy "users can create their own book articles"
  on public.book_articles for insert
  to authenticated
  with check (auth.uid() = author_id);

create policy "users can update their own book articles"
  on public.book_articles for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

create policy "users can delete their own book articles"
  on public.book_articles for delete
  to authenticated
  using (auth.uid() = author_id);

create policy "visitors can join launch waitlist"
  on public.launch_waitlist for insert
  to anon
  with check (
    length(btrim(full_name)) between 1 and 160
    and
    length(btrim(email)) > 0
    and (launch_region = 'other' or launch_region ~ '^[A-Z]{2}$')
    and phone_type in ('iphone', 'android')
    and planned_book_external_source = 'open_library'
    and length(btrim(planned_book_external_id)) > 0
    and length(btrim(planned_book_title)) > 0
    and reading_pattern in ('occasional', 'burst', 'steady', 'daily', 'multiple_books')
    and testing_interest in ('very_interested', 'somewhat_interested', 'just_curious')
    and reading_experience_gap in (
      'isolating',
      'display_reading_life',
      'accountability_motivation',
      'same_book_conversation',
      'other'
    )
    and marketing_consent_at is not null
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-photos',
  'profile-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "profile photos are publicly readable"
  on storage.objects for select
  using (bucket_id = 'profile-photos');

create policy "users can upload their own profile photos"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users can update their own profile photos"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users can delete their own profile photos"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'profile-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media',
  'chat-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "matched users can read chat media"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-media'
    and exists (
      select 1
      from public.matches
      where matches.id::text = (storage.foldername(name))[1]
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

create policy "matched users can upload chat media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.matches
      where matches.id::text = (storage.foldername(name))[1]
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

create policy "senders can update their chat media"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  )
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy "senders can delete their chat media"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

grant usage on schema public to authenticated;
grant usage on schema public to anon;
grant usage on schema public to service_role;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.books to authenticated;
grant select, insert, update, delete on public.user_book_profiles to authenticated;
grant select, insert, update, delete on public.user_library_books to authenticated;
grant select, insert, update on public.connection_requests to authenticated;
grant select on public.matches to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update on public.chat_read_states to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
grant select, insert, update, delete on public.book_articles to authenticated;
grant insert on public.launch_waitlist to anon;

grant select on public.profiles to service_role;
grant select on public.matches to service_role;
grant select on public.messages to service_role;
grant select, update on public.push_tokens to service_role;

revoke all on function public.accept_connection_request(uuid) from public;
grant execute on function public.accept_connection_request(uuid) to authenticated;

revoke all on function public.discover_readers_for_book(uuid) from public;
grant execute on function public.discover_readers_for_book(uuid) to authenticated;

revoke all on function public.mark_match_read_through(uuid, timestamptz) from public;
grant execute on function public.mark_match_read_through(uuid, timestamptz) to authenticated;

revoke all on function public.count_unread_messages() from public;
grant execute on function public.count_unread_messages() to authenticated;

revoke all on function public.count_badge_items_for_user(uuid) from public;
grant execute on function public.count_badge_items_for_user(uuid) to service_role;

revoke all on function public.upsert_push_token(text, text, text) from public;
grant execute on function public.upsert_push_token(text, text, text) to authenticated;

revoke all on function public.remove_match(uuid) from public;
grant execute on function public.remove_match(uuid) to authenticated;

revoke all on function public.list_user_chats() from public;
grant execute on function public.list_user_chats() to authenticated;
revoke all on function public.search_profiles(text) from public;
grant execute on function public.search_profiles(text) to authenticated;

revoke all on function public.current_reader_counts_for_books(text, text[]) from public;
grant execute on function public.current_reader_counts_for_books(text, text[]) to authenticated;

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
