create table if not exists public.launch_waitlist (
  id uuid primary key default gen_random_uuid(),
  full_name text,
  email text not null check (position('@' in email) > 1),
  launch_region text,
  phone_type text not null check (phone_type in ('iphone', 'android')),
  planned_book_title text not null check (length(btrim(planned_book_title)) > 0),
  planned_book_author text,
  planned_book_external_source text,
  planned_book_external_id text,
  reading_pattern text not null check (
    reading_pattern in ('occasional', 'burst', 'steady', 'daily', 'multiple_books')
  ),
  reading_habits_notes text,
  testing_interest text,
  reading_experience_gap text,
  reading_experience_gap_other_notes text,
  notes text,
  marketing_consent_at timestamptz not null,
  source text not null default 'landing',
  created_at timestamptz not null default now()
);

create unique index if not exists launch_waitlist_email_lower_key
  on public.launch_waitlist (lower(email));

alter table public.launch_waitlist
  add column if not exists full_name text;

alter table public.launch_waitlist
  add column if not exists launch_region text;

alter table public.launch_waitlist
  add column if not exists planned_book_external_source text;

alter table public.launch_waitlist
  add column if not exists planned_book_external_id text;

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_full_name_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_full_name_check
  check (
    full_name is null
    or length(btrim(full_name)) between 1 and 160
  );

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_launch_region_check;

update public.launch_waitlist
set launch_region = case launch_region
  when 'bali_indonesia' then 'ID'
  when 'canada' then 'CA'
  when 'united_states' then 'US'
  else launch_region
end
where launch_region in ('bali_indonesia', 'canada', 'united_states');

alter table public.launch_waitlist
  add constraint launch_waitlist_launch_region_check
  check (
    launch_region is null
    or launch_region = 'other'
    or launch_region ~ '^[A-Z]{2}$'
  );

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_planned_book_external_source_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_planned_book_external_source_check
  check (
    planned_book_external_source is null
    or planned_book_external_source = 'open_library'
  );

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_planned_book_external_id_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_planned_book_external_id_check
  check (
    planned_book_external_id is null
    or length(btrim(planned_book_external_id)) > 0
  );

alter table public.launch_waitlist
  add column if not exists reading_pattern text;

alter table public.launch_waitlist
  add column if not exists reading_habits_notes text;

alter table public.launch_waitlist
  add column if not exists testing_interest text;

alter table public.launch_waitlist
  add column if not exists reading_experience_gap text;

alter table public.launch_waitlist
  add column if not exists reading_experience_gap_other_notes text;

update public.launch_waitlist
set reading_pattern = 'occasional'
where reading_pattern is null;

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_reading_pattern_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_reading_pattern_check
  check (reading_pattern in ('occasional', 'burst', 'steady', 'daily', 'multiple_books'));

alter table public.launch_waitlist
  alter column reading_pattern set not null;

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_testing_interest_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_testing_interest_check
  check (
    testing_interest is null
    or testing_interest in ('very_interested', 'somewhat_interested', 'just_curious')
  );

alter table public.launch_waitlist
  drop constraint if exists launch_waitlist_reading_experience_gap_check;

alter table public.launch_waitlist
  add constraint launch_waitlist_reading_experience_gap_check
  check (
    reading_experience_gap is null
    or reading_experience_gap in (
      'isolating',
      'display_reading_life',
      'accountability_motivation',
      'same_book_conversation',
      'other'
    )
  );

alter table public.launch_waitlist enable row level security;

drop policy if exists "visitors can join launch waitlist" on public.launch_waitlist;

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

grant usage on schema public to anon;
grant insert on public.launch_waitlist to anon;
