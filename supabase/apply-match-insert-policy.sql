create policy "matched users can create matches"
  on public.matches for insert
  to authenticated
  with check (auth.uid() = user_a_id or auth.uid() = user_b_id);

grant select, insert on public.matches to authenticated;
