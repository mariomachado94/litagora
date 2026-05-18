grant usage on schema public to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.books to authenticated;
grant select, insert, update, delete on public.user_book_profiles to authenticated;
grant select, insert, update, delete on public.user_library_books to authenticated;
grant select, insert, update on public.connection_requests to authenticated;
grant select on public.matches to authenticated;
grant select, insert on public.messages to authenticated;
