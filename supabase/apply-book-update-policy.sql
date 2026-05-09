create policy "signed-in users can update books"
  on public.books for update
  to authenticated
  using (true)
  with check (true);

grant select, insert, update on public.books to authenticated;
