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

revoke all on function public.current_reader_counts_for_books(text, text[]) from public;
grant execute on function public.current_reader_counts_for_books(text, text[]) to authenticated;
