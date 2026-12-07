-- Run after the existing listening-history RPCs have been installed.
-- Preserve existing history; old rows remain NULL when their context is unknown.
begin;

alter table public.listening_history
  add column if not exists mood_id text,
  add column if not exists activity_id text;

-- Keep context and the existing atomic history/play_count write in one transaction.
-- Separate names preserve the signatures used by older clients.
create or replace function public.record_backend_listening_history_with_context(
  p_playback_id text, p_user_id uuid, p_track_id uuid,
  p_listened_sec integer, p_duration_sec double precision,
  p_end_reason text, p_played_at timestamptz,
  p_journey_id uuid default null, p_mood_id text default null,
  p_stage text default null, p_activity_id text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if (p_mood_id is not null and p_mood_id not in (
    'deep_focus', 'calm_unwind', 'energy_boost', 'heartbreak_healing',
    'creative_spark', 'melancholy_chill', 'euphoric_bliss', 'night_serenade'
  )) or (p_activity_id is not null and p_activity_id not in (
    'deep_work', 'meditation', 'workout', 'sleep'
  )) then
    raise exception 'Invalid listening context' using errcode = '22023';
  end if;

  -- This existing RPC validates app_users and performs the deduplicated write.
  v_result := public.record_backend_listening_history(
    p_playback_id => p_playback_id, p_user_id => p_user_id, p_track_id => p_track_id,
    p_listened_sec => p_listened_sec, p_duration_sec => p_duration_sec,
    p_end_reason => p_end_reason, p_played_at => p_played_at,
    p_journey_id => p_journey_id, p_mood_id => p_mood_id, p_stage => p_stage
  );
  if v_result ->> 'recorded' = 'true' then
    update public.listening_history
      set mood_id = p_mood_id, activity_id = p_activity_id
      where user_id = p_user_id and playback_id = p_playback_id;
  end if;
  return v_result;
end;
$$;

revoke all on function public.record_backend_listening_history_with_context(
  text, uuid, uuid, integer, double precision, text, timestamptz, uuid, text, text, text
) from public, anon, authenticated;
grant execute on function public.record_backend_listening_history_with_context(
  text, uuid, uuid, integer, double precision, text, timestamptz, uuid, text, text, text
) to service_role;

create or replace function public.record_listening_history_with_context(
  p_playback_id text, p_user_id uuid, p_track_id uuid,
  p_listened_sec integer, p_duration_sec double precision,
  p_end_reason text, p_played_at timestamptz,
  p_journey_id uuid default null, p_mood_id text default null,
  p_stage text default null, p_activity_id text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Authentication required for this user' using errcode = '42501';
  end if;
  if (p_mood_id is not null and p_mood_id not in (
    'deep_focus', 'calm_unwind', 'energy_boost', 'heartbreak_healing',
    'creative_spark', 'melancholy_chill', 'euphoric_bliss', 'night_serenade'
  )) or (p_activity_id is not null and p_activity_id not in (
    'deep_work', 'meditation', 'workout', 'sleep'
  )) then
    raise exception 'Invalid listening context' using errcode = '22023';
  end if;

  v_result := public.record_listening_history(
    p_playback_id => p_playback_id, p_user_id => p_user_id, p_track_id => p_track_id,
    p_listened_sec => p_listened_sec, p_duration_sec => p_duration_sec,
    p_end_reason => p_end_reason, p_played_at => p_played_at,
    p_journey_id => p_journey_id, p_mood_id => p_mood_id, p_stage => p_stage
  );
  if v_result ->> 'recorded' = 'true' then
    update public.listening_history
      set mood_id = p_mood_id, activity_id = p_activity_id
      where user_id = p_user_id and playback_id = p_playback_id;
  end if;
  return v_result;
end;
$$;

revoke all on function public.record_listening_history_with_context(
  text, uuid, uuid, integer, double precision, text, timestamptz, uuid, text, text, text
) from public, anon;
grant execute on function public.record_listening_history_with_context(
  text, uuid, uuid, integer, double precision, text, timestamptz, uuid, text, text, text
) to authenticated;

notify pgrst, 'reload schema';
commit;
