begin;

alter table public.moodflow_ai_track_metadata
  add column if not exists sources text[] not null default '{}',
  add column if not exists historical_tiktok_date date,
  add column if not exists historical_tiktok_rank integer
    check (historical_tiktok_rank > 0);

create or replace function public.moodflow_merge_catalog_evidence(p_items jsonb)
returns integer
language sql
security invoker
set search_path = ''
as $function$
  with incoming as (
    select distinct on (item.track_id)
      item.track_id, item.tags, item.sources, item.release_year, item.version,
      item.tiktok_rank, item.tiktok_chart_date, item.chart_rank, item.chart_date,
      item.historical_tiktok_rank, item.historical_tiktok_date
    from pg_catalog.jsonb_to_recordset(
      case when pg_catalog.jsonb_typeof(p_items) = 'array' then p_items else '[]'::jsonb end
    ) as item(
      track_id uuid, title text, tags text[], sources text[], release_year smallint, version text,
      tiktok_rank integer, tiktok_chart_date date, chart_rank integer, chart_date date,
      historical_tiktok_rank integer, historical_tiktok_date date
    )
    join public.tracks t on t.id = item.track_id and t.title = item.title
    where t.deleted_at is null and t.audio_url <> ''
    order by item.track_id
    limit 500
  ), saved as (
    insert into public.moodflow_ai_track_metadata as current_metadata (
      track_id, tags, sources, release_year, version, tiktok_rank, tiktok_chart_date, chart_rank, chart_date,
      historical_tiktok_rank, historical_tiktok_date
    )
    select track_id, coalesce(tags, '{}'), coalesce(sources, '{}'), release_year, version,
      tiktok_rank, tiktok_chart_date, chart_rank, chart_date, historical_tiktok_rank, historical_tiktok_date
    from incoming
    on conflict (track_id) do update set
      tags = array(select distinct tag from pg_catalog.unnest(current_metadata.tags || excluded.tags) as tag order by tag),
      sources = array(select distinct source from pg_catalog.unnest(current_metadata.sources || excluded.sources) as source order by source),
      release_year = coalesce(current_metadata.release_year, excluded.release_year),
      version = coalesce(current_metadata.version, excluded.version),
      tiktok_rank = case when excluded.tiktok_chart_date > coalesce(current_metadata.tiktok_chart_date, '-infinity'::date)
        then excluded.tiktok_rank else current_metadata.tiktok_rank end,
      tiktok_chart_date = greatest(current_metadata.tiktok_chart_date, excluded.tiktok_chart_date),
      chart_rank = case when excluded.chart_date > coalesce(current_metadata.chart_date, '-infinity'::date)
        then excluded.chart_rank else current_metadata.chart_rank end,
      chart_date = greatest(current_metadata.chart_date, excluded.chart_date),
      historical_tiktok_rank = case when current_metadata.historical_tiktok_date is null
        or excluded.historical_tiktok_date < current_metadata.historical_tiktok_date
        then excluded.historical_tiktok_rank else current_metadata.historical_tiktok_rank end,
      historical_tiktok_date = least(current_metadata.historical_tiktok_date, excluded.historical_tiktok_date)
    returning track_id
  )
  select count(*)::integer from saved;
$function$;

revoke all on function public.moodflow_merge_catalog_evidence(jsonb) from public, anon, authenticated;
grant execute on function public.moodflow_merge_catalog_evidence(jsonb) to service_role;

notify pgrst, 'reload schema';
commit;
