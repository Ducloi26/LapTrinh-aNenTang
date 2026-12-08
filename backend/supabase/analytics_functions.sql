-- Aggregate functions used by Discover and My Music.
-- These functions read existing application data and do not insert sample rows.

CREATE OR REPLACE FUNCTION public.get_public_journey_play_counts()
RETURNS TABLE (journey_id uuid, play_count bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT j.id, COUNT(lh.id)::bigint
  FROM public.journeys AS j
  LEFT JOIN public.listening_history AS lh ON lh.journey_id = j.id
  WHERE j.is_public IS TRUE
    AND j.deleted_at IS NULL
  GROUP BY j.id;
$$;

REVOKE ALL ON FUNCTION public.get_public_journey_play_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_journey_play_counts()
  TO anon, authenticated;

ALTER TABLE public.journeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.listening_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow user favorites all"
  ON public.user_favorites;
DROP POLICY IF EXISTS "Users manage own favorites"
  ON public.user_favorites;
CREATE POLICY "Users manage own favorites"
  ON public.user_favorites
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Allow listening history all"
  ON public.listening_history;
DROP POLICY IF EXISTS "Users manage own listening history"
  ON public.listening_history;
CREATE POLICY "Users manage own listening history"
  ON public.listening_history
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users manage own journeys"
  ON public.journeys;
CREATE POLICY "Users manage own journeys"
  ON public.journeys
  FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Anyone can read public journeys"
  ON public.journeys;
CREATE POLICY "Anyone can read public journeys"
  ON public.journeys
  FOR SELECT TO anon, authenticated
  USING (is_public IS TRUE AND deleted_at IS NULL);

ALTER TABLE public.journey_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.artists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can read public journey tracks"
  ON public.journey_tracks;
CREATE POLICY "Public can read public journey tracks"
  ON public.journey_tracks
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.journeys AS j
      WHERE j.id = journey_tracks.journey_id
        AND j.is_public IS TRUE
        AND j.deleted_at IS NULL
    )
  );

DROP POLICY IF EXISTS "Public can read music catalog"
  ON public.tracks;
CREATE POLICY "Public can read music catalog"
  ON public.tracks
  FOR SELECT TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "Public can read artists"
  ON public.artists;
CREATE POLICY "Public can read artists"
  ON public.artists
  FOR SELECT TO anon, authenticated
  USING (TRUE);

CREATE OR REPLACE FUNCTION public.get_my_listening_summary()
RETURNS TABLE (
  total_hours numeric,
  favorite_genre text,
  top_artist text,
  top_mood text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH user_history AS MATERIALIZED (
    SELECT lh.listened_sec, lh.track_id, lh.journey_id
    FROM public.listening_history AS lh
    WHERE lh.user_id = (SELECT auth.uid())
  ),
  genre_counts AS (
    SELECT t.genre::text AS label, COUNT(*) AS count
    FROM user_history AS h
    JOIN public.tracks AS t ON t.id = h.track_id
    WHERE t.genre IS NOT NULL
    GROUP BY t.genre
    ORDER BY COUNT(*) DESC, t.genre
    LIMIT 1
  ),
  artist_counts AS (
    SELECT a.name::text AS label, COUNT(*) AS count
    FROM user_history AS h
    JOIN public.tracks AS t ON t.id = h.track_id
    JOIN public.artists AS a ON a.id = t.artist_id
    WHERE a.name IS NOT NULL
    GROUP BY a.name
    ORDER BY COUNT(*) DESC, a.name
    LIMIT 1
  ),
  mood_counts AS (
    SELECT j.mood_to::text AS label, COUNT(*) AS count
    FROM user_history AS h
    JOIN public.journeys AS j ON j.id = h.journey_id
    WHERE j.mood_to IS NOT NULL
    GROUP BY j.mood_to
    ORDER BY COUNT(*) DESC, j.mood_to
    LIMIT 1
  )
  SELECT
    COALESCE(
      (SELECT ROUND(SUM(h.listened_sec)::numeric / 3600, 1)
       FROM user_history AS h),
      0
    ),
    (SELECT label FROM genre_counts),
    (SELECT label FROM artist_counts),
    (SELECT label FROM mood_counts)
  ;
$$;

REVOKE ALL ON FUNCTION public.get_my_listening_summary() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_listening_summary() TO authenticated;
