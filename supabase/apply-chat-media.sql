insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'chat-media',
  'chat-media',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

alter table public.messages
  add column if not exists message_type text not null default 'text',
  add column if not exists media_path text,
  add column if not exists media_mime_type text,
  add column if not exists media_size_bytes integer,
  add column if not exists media_width integer,
  add column if not exists media_height integer;

alter table public.messages
  alter column body drop not null;

alter table public.messages
  drop constraint if exists messages_body_check,
  drop constraint if exists messages_message_type_check,
  drop constraint if exists messages_media_size_bytes_check,
  drop constraint if exists messages_media_width_check,
  drop constraint if exists messages_media_height_check,
  drop constraint if exists messages_content_check;

alter table public.messages
  add constraint messages_message_type_check
    check (message_type in ('text', 'image', 'gif')),
  add constraint messages_media_size_bytes_check
    check (media_size_bytes is null or media_size_bytes > 0),
  add constraint messages_media_width_check
    check (media_width is null or media_width > 0),
  add constraint messages_media_height_check
    check (media_height is null or media_height > 0),
  add constraint messages_content_check
    check (
      (
        message_type = 'text'
        and body is not null
        and length(trim(body)) > 0
        and media_path is null
      )
      or (
        message_type in ('image', 'gif')
        and media_path is not null
        and length(trim(media_path)) > 0
      )
    );

drop policy if exists "matched users can send messages" on public.messages;
create policy "matched users can send messages"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and (
      media_path is null
      or media_path like match_id::text || '/' || auth.uid()::text || '/%'
    )
    and exists (
      select 1
      from public.matches
      where matches.id = messages.match_id
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

drop function if exists public.list_user_chats();

create or replace function public.list_user_chats()
returns table (
  id uuid,
  user_a_id uuid,
  user_b_id uuid,
  origin_book_id uuid,
  created_at timestamptz,
  latest_activity_at timestamptz,
  latest_message_id uuid,
  latest_message_sender_id uuid,
  latest_message_type text,
  latest_message_body text,
  latest_message_media_path text,
  latest_message_media_mime_type text,
  latest_message_created_at timestamptz,
  unread_count integer,
  user_a_display_name text,
  user_a_email text,
  user_a_age integer,
  user_a_bio text,
  user_a_photo_url text,
  user_b_display_name text,
  user_b_email text,
  user_b_age integer,
  user_b_bio text,
  user_b_photo_url text,
  book_external_source text,
  book_external_id text,
  book_title text,
  book_author text,
  book_cover_url text
)
language sql
security definer
stable
set search_path = public
as $$
  select
    matches.id,
    matches.user_a_id,
    matches.user_b_id,
    matches.origin_book_id,
    matches.created_at,
    coalesce(latest_message.created_at, matches.created_at) as latest_activity_at,
    latest_message.id as latest_message_id,
    latest_message.sender_id as latest_message_sender_id,
    latest_message.message_type as latest_message_type,
    latest_message.body as latest_message_body,
    latest_message.media_path as latest_message_media_path,
    latest_message.media_mime_type as latest_message_media_mime_type,
    latest_message.created_at as latest_message_created_at,
    coalesce(unread_messages.unread_count, 0)::integer as unread_count,
    user_a.display_name as user_a_display_name,
    auth_user_a.email as user_a_email,
    user_a.age as user_a_age,
    user_a.bio as user_a_bio,
    user_a.photo_url as user_a_photo_url,
    user_b.display_name as user_b_display_name,
    auth_user_b.email as user_b_email,
    user_b.age as user_b_age,
    user_b.bio as user_b_bio,
    user_b.photo_url as user_b_photo_url,
    books.external_source as book_external_source,
    books.external_id as book_external_id,
    books.title as book_title,
    books.author as book_author,
    books.cover_url as book_cover_url
  from public.matches
  join public.profiles user_a on user_a.id = matches.user_a_id
  join auth.users auth_user_a on auth_user_a.id = matches.user_a_id
  join public.profiles user_b on user_b.id = matches.user_b_id
  join auth.users auth_user_b on auth_user_b.id = matches.user_b_id
  left join public.books on books.id = matches.origin_book_id
  left join public.chat_read_states
    on chat_read_states.match_id = matches.id
    and chat_read_states.user_id = auth.uid()
  left join lateral (
    select
      messages.id,
      messages.sender_id,
      messages.message_type,
      messages.body,
      messages.media_path,
      messages.media_mime_type,
      messages.created_at
    from public.messages
    where messages.match_id = matches.id
    order by messages.created_at desc, messages.id desc
    limit 1
  ) latest_message on true
  left join lateral (
    select count(*) as unread_count
    from public.messages
    where messages.match_id = matches.id
      and messages.sender_id <> auth.uid()
      and messages.created_at > coalesce(chat_read_states.last_read_at, '-infinity'::timestamptz)
  ) unread_messages on true
  where matches.user_a_id = auth.uid()
     or matches.user_b_id = auth.uid()
  order by coalesce(latest_message.created_at, matches.created_at) desc, matches.created_at desc;
$$;

revoke all on function public.list_user_chats() from public;
grant execute on function public.list_user_chats() to authenticated;

drop policy if exists "matched users can read chat media" on storage.objects;
drop policy if exists "matched users can upload chat media" on storage.objects;
drop policy if exists "senders can update their chat media" on storage.objects;
drop policy if exists "senders can delete their chat media" on storage.objects;

create policy "matched users can read chat media"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'chat-media'
    and exists (
      select 1
      from public.matches
      where matches.id::text = (storage.foldername(name))[1]
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

create policy "matched users can upload chat media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1
      from public.matches
      where matches.id::text = (storage.foldername(name))[1]
        and (matches.user_a_id = auth.uid() or matches.user_b_id = auth.uid())
    )
  );

create policy "senders can update their chat media"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  )
  with check (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

create policy "senders can delete their chat media"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = auth.uid()::text
  );
