begin;

create table if not exists public.moodflow_ai_track_metadata (
  track_id uuid primary key,
  subgenres text[] not null default '{}',
  tags text[] not null default '{}',
  mood_tags text[] not null default '{}',
  version text,
  instrumental boolean,
  play_allowed boolean not null default true,
  release_date date,
  release_year smallint check (release_year between 1900 and 2200),
  tiktok_rank integer check (tiktok_rank > 0),
  tiktok_chart_date date,
  chart_rank integer check (chart_rank > 0),
  chart_date date,
  trending_score real check (trending_score between 0 and 100),
  trending_chart_date date
);

create table if not exists public.moodflow_ai_track_feedback (
  user_id uuid not null,
  track_id uuid not null,
  reaction text not null check (reaction in ('like', 'dislike')),
  updated_at timestamptz not null default now(),
  primary key (user_id, track_id)
);

alter table public.moodflow_ai_track_metadata enable row level security;
alter table public.moodflow_ai_track_feedback enable row level security;
revoke all on public.moodflow_ai_track_metadata, public.moodflow_ai_track_feedback from public, anon, authenticated;
grant select, insert, update on public.moodflow_ai_track_metadata, public.moodflow_ai_track_feedback to service_role;

create index if not exists moodflow_ai_feedback_recent_idx
  on public.moodflow_ai_track_feedback (user_id, updated_at desc);

do $catalog$
declare
  tracks_name text := case when to_regclass('public.bai_hat') is not null then 'bai_hat' else 'tracks' end;
  artists_name text := case when to_regclass('public.ca_si') is not null then 'ca_si' else 'artists' end;
  features_name text := case when to_regclass('public.dac_trung_bai_hat') is not null then 'dac_trung_bai_hat' else 'track_features' end;
  moods_name text := case when to_regclass('public.diem_tam_trang_bai_hat') is not null then 'diem_tam_trang_bai_hat' else 'track_mood_scores' end;
  history_name text := case when to_regclass('public.lich_su_nghe') is not null then 'lich_su_nghe' else 'listening_history' end;
  accounts_name text := case when to_regclass('public.tai_khoan') is not null then 'tai_khoan' else 'app_users' end;
  moods_selection text;
begin
  execute format('create index if not exists moodflow_ai_active_catalog_idx on public.%I (id) where deleted_at is null and audio_url <> ''''', tracks_name);
  if to_regclass(format('public.%I', history_name)) is not null then
    execute format('create index if not exists moodflow_ai_history_recent_idx on public.%I (user_id, played_at desc)', history_name);
  end if;

  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'moodflow_ai_metadata_track_fkey'
      and conrelid = 'public.moodflow_ai_track_metadata'::regclass) then
    execute format('alter table public.moodflow_ai_track_metadata add constraint moodflow_ai_metadata_track_fkey foreign key (track_id) references public.%I(id) on delete cascade', tracks_name);
  end if;
  if not exists (select 1 from pg_catalog.pg_constraint where conname = 'moodflow_ai_feedback_track_fkey'
      and conrelid = 'public.moodflow_ai_track_feedback'::regclass) then
    execute format('alter table public.moodflow_ai_track_feedback add constraint moodflow_ai_feedback_track_fkey foreign key (track_id) references public.%I(id) on delete cascade', tracks_name);
  end if;
  if to_regclass(format('public.%I', accounts_name)) is not null and not exists
      (select 1 from pg_catalog.pg_constraint where conname = 'moodflow_ai_feedback_user_fkey'
        and conrelid = 'public.moodflow_ai_track_feedback'::regclass) then
    execute format('alter table public.moodflow_ai_track_feedback add constraint moodflow_ai_feedback_user_fkey foreign key (user_id) references public.%I(id) on delete cascade', accounts_name);
  end if;

  moods_selection := case when to_regclass(format('public.%I', moods_name)) is not null then
    format('(select jsonb_agg(jsonb_build_object(''mood_id'', ms.mood_id, ''score'', ms.score)) from public.%I ms where ms.track_id = t.id)', moods_name)
  else 'null::jsonb' end;

  -- Parameters are typed UUIDs, never dynamically supplied SQL. Identifier
  -- formatting happens once during migration for both supported schemas.
  execute format($function$
    create or replace function public.moodflow_ai_catalog_page(p_after uuid, p_limit integer, p_track_ids uuid[])
    returns table (id uuid, title text, genre text, duration_sec integer, cover_url text,
      audio_url text, play_count bigint, artists jsonb, track_features jsonb, mood_scores jsonb, metadata jsonb)
    language sql stable security invoker set search_path = ''
    as $body$
      select t.id, t.title::text, t.genre::text, t.duration_sec, t.cover_url, t.audio_url, t.play_count::bigint,
        case when a.id is null then null else jsonb_build_object('name', a.name, 'main_genres', to_jsonb(a)->'main_genres') end,
        case when f.track_id is null then null else jsonb_build_object('bpm', f.bpm, 'energy', f.energy,
          'valence', f.valence, 'acousticness', to_jsonb(f)->'acousticness', 'instrumentalness', f.instrumentalness,
          'vocal_intensity', to_jsonb(f)->'vocal_intensity', 'is_estimated', to_jsonb(f)->'is_estimated') end,
        %s, to_jsonb(m)
      from public.%I t
      left join public.%I a on a.id = t.artist_id
      left join public.%I f on f.track_id = t.id
      left join public.moodflow_ai_track_metadata m on m.track_id = t.id
      where t.deleted_at is null and t.audio_url <> '' and coalesce(m.play_allowed, true)
        and (p_after is null or t.id > p_after) and (p_track_ids is null or t.id = any(p_track_ids))
      order by t.id
      limit greatest(1, least(coalesce(p_limit, 500), 500))
    $body$;
  $function$, moods_selection, tracks_name, artists_name, features_name);
end;
$catalog$;

revoke all on function public.moodflow_ai_catalog_page(uuid, integer, uuid[]) from public, anon, authenticated;
grant execute on function public.moodflow_ai_catalog_page(uuid, integer, uuid[]) to service_role;

notify pgrst, 'reload schema';
commit;
