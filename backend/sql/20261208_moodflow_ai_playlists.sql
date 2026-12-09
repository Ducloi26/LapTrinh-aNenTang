begin;

create table if not exists public.moodflow_ai_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  track_ids uuid[] not null check (cardinality(track_ids) between 1 and 100 and array_position(track_ids, null) is null),
  created_at timestamptz not null default now()
);

create index if not exists moodflow_ai_playlists_user_created_idx
  on public.moodflow_ai_playlists (user_id, created_at desc);

alter table public.moodflow_ai_playlists enable row level security;
revoke all on public.moodflow_ai_playlists from public, anon, authenticated;
grant select, insert on public.moodflow_ai_playlists to service_role;

create or replace function public.moodflow_ai_save_playlist(p_user_id uuid, p_title text, p_track_ids uuid[])
returns table (id uuid, title text, created_at timestamptz)
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if p_user_id is null or p_track_ids is null or cardinality(p_track_ids) not between 1 and 100
    or (select count(distinct track_id) from unnest(p_track_ids) as input(track_id)) <> cardinality(p_track_ids) then
    raise exception using errcode = '22023', message = 'AI_PLAYLIST_INVALID';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 842618));
  if (select count(*) from public.moodflow_ai_playlists p where p.user_id = p_user_id) >= 50 then
    raise exception using errcode = 'P0001', message = 'AI_PLAYLIST_LIMIT';
  end if;
  return query
    insert into public.moodflow_ai_playlists as p(user_id, title, track_ids)
    values (p_user_id, btrim(p_title), p_track_ids)
    returning p.id, p.title, p.created_at;
end;
$$;

revoke execute on function public.moodflow_ai_save_playlist(uuid,text,uuid[]) from public, anon, authenticated;
grant execute on function public.moodflow_ai_save_playlist(uuid,text,uuid[]) to service_role;

commit;
