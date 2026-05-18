create table if not exists public.user_library_books (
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

create unique index if not exists user_library_books_top_shelf_position_key
  on public.user_library_books (user_id, top_shelf_position)
  where top_shelf_position is not null;

insert into public.user_library_books (
  user_id,
  book_id,
  top_shelf_position,
  created_at,
  updated_at
)
select
  user_id,
  book_id,
  position,
  created_at,
  now()
from public.top_books
on conflict (user_id, book_id) do update
  set top_shelf_position = excluded.top_shelf_position,
      updated_at = now();

drop table public.top_books;

alter table public.user_library_books enable row level security;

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

drop trigger if exists enforce_user_library_books_limits on public.user_library_books;

create trigger enforce_user_library_books_limits
  before insert or update on public.user_library_books
  for each row execute function public.enforce_user_library_books_limits();

drop policy if exists "users can manage their library books" on public.user_library_books;
create policy "users can manage their library books"
  on public.user_library_books for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "library books are readable by signed-in users" on public.user_library_books;
create policy "library books are readable by signed-in users"
  on public.user_library_books for select
  to authenticated
  using (true);

grant select, insert, update, delete on public.user_library_books to authenticated;
