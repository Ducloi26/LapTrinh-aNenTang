begin;

-- Write model estimates only to unknown fields; preserve existing BPM and curated values.
create or replace function public.fill_audius_track_features(
  p_track_id uuid, p_energy integer, p_instrumentalness integer, p_valence integer
)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_energy is null or p_energy not between 0 and 100
    or p_instrumentalness is null or p_instrumentalness not between 0 and 100
    or p_valence is null or p_valence not between 0 and 100 then
    raise exception 'Invalid audio analysis features' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tracks where id=p_track_id) then
    raise exception 'Track does not exist' using errcode = '23503';
  end if;
  insert into public.track_features(track_id,energy,instrumentalness,valence,is_estimated)
    values(p_track_id,p_energy,p_instrumentalness,p_valence,true)
  on conflict(track_id) do update set
    energy=coalesce(track_features.energy,excluded.energy),
    instrumentalness=coalesce(track_features.instrumentalness,excluded.instrumentalness),
    valence=coalesce(track_features.valence,excluded.valence),
    is_estimated=true
  where track_features.energy is null or track_features.instrumentalness is null or track_features.valence is null;
end;
$$;

revoke all on function public.fill_audius_track_features(uuid,integer,integer,integer) from public,anon,authenticated;
grant execute on function public.fill_audius_track_features(uuid,integer,integer,integer) to service_role;
notify pgrst, 'reload schema';
commit;
