create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null,
  platform text not null check (platform in ('ios', 'android')),
  device_id text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (user_id, device_id)
);

create index if not exists push_tokens_user_id_active_idx
  on public.push_tokens (user_id)
  where is_active;

create index if not exists push_tokens_expo_push_token_active_idx
  on public.push_tokens (expo_push_token)
  where is_active;

alter table public.push_tokens enable row level security;

drop policy if exists "users can read their push tokens" on public.push_tokens;
create policy "users can read their push tokens"
  on public.push_tokens for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "users can create their push tokens" on public.push_tokens;
create policy "users can create their push tokens"
  on public.push_tokens for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "users can update their push tokens" on public.push_tokens;
create policy "users can update their push tokens"
  on public.push_tokens for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users can delete their push tokens" on public.push_tokens;
create policy "users can delete their push tokens"
  on public.push_tokens for delete
  to authenticated
  using (auth.uid() = user_id);

grant usage on schema public to service_role;

grant select, insert, update, delete on public.push_tokens to authenticated;
grant select on public.profiles to service_role;
grant select on public.matches to service_role;
grant select on public.messages to service_role;
grant select, update on public.push_tokens to service_role;

create or replace function public.upsert_push_token(
  p_expo_push_token text,
  p_platform text,
  p_device_id text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  next_push_token_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;

  if nullif(trim(p_expo_push_token), '') is null then
    raise exception 'Push token is required.';
  end if;

  if p_platform not in ('ios', 'android') then
    raise exception 'Unsupported push token platform.';
  end if;

  if nullif(trim(p_device_id), '') is null then
    raise exception 'Device id is required.';
  end if;

  update public.push_tokens
    set is_active = false,
        updated_at = now()
    where expo_push_token = trim(p_expo_push_token)
      and user_id <> auth.uid();

  insert into public.push_tokens (
    user_id,
    expo_push_token,
    platform,
    device_id,
    is_active,
    updated_at,
    last_seen_at
  )
    values (
      auth.uid(),
      trim(p_expo_push_token),
      p_platform,
      trim(p_device_id),
      true,
      now(),
      now()
    )
    on conflict (user_id, device_id) do update
      set expo_push_token = excluded.expo_push_token,
          platform = excluded.platform,
          is_active = true,
          updated_at = now(),
          last_seen_at = now()
    returning id into next_push_token_id;

  update public.push_tokens
    set is_active = false,
        updated_at = now()
    where user_id = auth.uid()
      and platform = p_platform
      and id <> next_push_token_id
      and is_active;

  return next_push_token_id;
end;
$$;

revoke all on function public.upsert_push_token(text, text, text) from public;
grant execute on function public.upsert_push_token(text, text, text) to authenticated;
