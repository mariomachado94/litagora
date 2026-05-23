drop function if exists public.discover_readers_for_book(uuid);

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

revoke all on function public.discover_readers_for_book(uuid) from public;
grant execute on function public.discover_readers_for_book(uuid) to authenticated;
