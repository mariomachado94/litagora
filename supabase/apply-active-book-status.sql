alter table public.user_book_profiles
  add column if not exists active_book_status text not null default 'starting';

update public.user_book_profiles
set active_book_status = 'starting'
where active_book_status is null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_book_profiles_active_book_status_check'
  ) then
    alter table public.user_book_profiles
      add constraint user_book_profiles_active_book_status_check
      check (active_book_status in ('starting', 'underway', 'halfway', 'final_stretch', 'finished'));
  end if;
end $$;
