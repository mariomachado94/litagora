with ranked_active_push_tokens as (
  select
    id,
    row_number() over (
      partition by user_id, platform
      order by last_seen_at desc, updated_at desc, created_at desc, id desc
    ) as active_rank
  from public.push_tokens
  where is_active
)
update public.push_tokens
  set is_active = false,
      updated_at = now()
  from ranked_active_push_tokens
  where push_tokens.id = ranked_active_push_tokens.id
    and ranked_active_push_tokens.active_rank > 1;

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
