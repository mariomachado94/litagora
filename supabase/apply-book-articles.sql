create table if not exists public.book_articles (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  book_id uuid not null references public.books(id) on delete cascade,
  body_markdown text not null check (length(trim(body_markdown)) > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (author_id, book_id)
);

create index if not exists book_articles_author_id_idx
  on public.book_articles (author_id, updated_at desc);

alter table public.book_articles enable row level security;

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

drop trigger if exists touch_book_article_updated_at on public.book_articles;
create trigger touch_book_article_updated_at
  before update on public.book_articles
  for each row execute function public.touch_book_article_updated_at();

drop policy if exists "users can read visible book articles" on public.book_articles;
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

drop policy if exists "users can create their own book articles" on public.book_articles;
create policy "users can create their own book articles"
  on public.book_articles for insert
  to authenticated
  with check (auth.uid() = author_id);

drop policy if exists "users can update their own book articles" on public.book_articles;
create policy "users can update their own book articles"
  on public.book_articles for update
  to authenticated
  using (auth.uid() = author_id)
  with check (auth.uid() = author_id);

drop policy if exists "users can delete their own book articles" on public.book_articles;
create policy "users can delete their own book articles"
  on public.book_articles for delete
  to authenticated
  using (auth.uid() = author_id);

grant select, insert, update, delete on public.book_articles to authenticated;
