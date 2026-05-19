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
  has_written_about boolean not null default false,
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
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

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

alter table public.profiles enable row level security;
alter table public.books enable row level security;
alter table public.user_book_profiles enable row level security;
alter table public.user_library_books enable row level security;
alter table public.connection_requests enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.book_articles enable row level security;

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
  result_section text
)
language sql
stable
set search_path = public
as $$
  with viewer as (
    select
      p.location_enabled,
      p.latitude,
      p.longitude,
      p.radius_km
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
      p.radius_km,
      viewer.location_enabled as viewer_location_enabled,
      viewer.latitude as viewer_latitude,
      viewer.longitude as viewer_longitude,
      viewer.radius_km as viewer_radius_km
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
        and measured.viewer_radius_km is not null
        and measured.distance_km is not null
      then 'nearby'
      when measured.viewer_location_enabled
        and measured.viewer_latitude is not null
        and measured.viewer_longitude is not null
        and measured.viewer_radius_km is not null
      then 'location_unknown'
      else 'all'
    end as result_section
  from measured
  where not (
    measured.viewer_location_enabled
    and measured.viewer_latitude is not null
    and measured.viewer_longitude is not null
    and measured.viewer_radius_km is not null
  )
  or measured.distance_km <= measured.viewer_radius_km
  or measured.distance_km is null
  order by
    case
      when measured.distance_km is not null then 0
      else 1
    end,
    measured.distance_km asc nulls last,
    measured.display_name asc;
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
    and exists (
      select 1
      from public.matches
      where matches.id = messages.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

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

grant usage on schema public to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.books to authenticated;
grant select, insert, update, delete on public.user_book_profiles to authenticated;
grant select, insert, update, delete on public.user_library_books to authenticated;
grant select, insert, update on public.connection_requests to authenticated;
grant select on public.matches to authenticated;
grant select, insert on public.messages to authenticated;
grant select, insert, update, delete on public.book_articles to authenticated;

revoke all on function public.accept_connection_request(uuid) from public;
grant execute on function public.accept_connection_request(uuid) to authenticated;

revoke all on function public.discover_readers_for_book(uuid) from public;
grant execute on function public.discover_readers_for_book(uuid) to authenticated;
