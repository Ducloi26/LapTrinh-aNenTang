import { Router, Request, Response, NextFunction } from 'express';
import { supabase } from '../db';

const router = Router();

interface JourneyTrackRow {
  stage_key: string;
  position: number;
  tracks: {
    title?: string | null;
    artists?: { name?: string | null } | { name?: string | null }[] | null;
  } | null;
}

interface JourneyRow {
  id: string;
  title: string;
  description?: string | null;
  mood_from: string | null;
  mood_to: string | null;
  activity: string | null;
  duration_min: number | null;
  saves_count: number | null;
  journey_tracks: JourneyTrackRow[] | null;
}

interface PlayCountRow {
  journey_id: string;
  play_count: number;
}

function matchesMood(value: string | null, filter: string): boolean {
  if (!value) return false;
  const aliases: Record<string, string[]> = {
    deep_focus: ['deep_focus', 'focus'],
    calm_unwind: ['calm_unwind', 'calm', 'heartbreak_healing'],
    energy_boost: ['energy_boost', 'energetic'],
    night_serenade: ['night_serenade', 'dreamy'],
  };
  return (aliases[filter] ?? [filter]).includes(value.toLowerCase());
}

function matchesActivity(value: string | null, filter: string): boolean {
  if (!value) return false;
  const aliases: Record<string, string[]> = {
    deep_work: ['deep_work', 'work', 'coding', 'study'],
    meditation: ['meditation', 'relax', 'walking'],
    sleep: ['sleep'],
    workout: ['workout', 'running'],
  };
  return (aliases[filter] ?? [filter]).includes(value.toLowerCase());
}

function matchesSearch(journey: JourneyRow, query: string): boolean {
  const text = query.toLocaleLowerCase();
  if (
    journey.title.toLocaleLowerCase().includes(text) ||
    (journey.description ?? '').toLocaleLowerCase().includes(text)
  ) {
    return true;
  }

  return (journey.journey_tracks ?? []).some(({ tracks }) => {
    if (!tracks) return false;
    const artists = Array.isArray(tracks.artists)
      ? tracks.artists.map((artist) => artist.name)
      : [tracks.artists?.name];
    return [tracks.title, ...artists].some((field) =>
      String(field ?? '').toLocaleLowerCase().includes(text)
    );
  });
}

router.get('/', async (req: Request, res: Response) => {
  const query = String(req.query.q ?? '').trim();
  const activity = String(req.query.activity ?? '').trim().toLowerCase();
  const moodTo = String(req.query.mood_to ?? '').trim().toLowerCase();

  if (query.length > 100) {
    return res.status(400).json({
      success: false,
      message: 'Từ khóa tìm kiếm không được dài quá 100 ký tự.',
    });
  }

  const { data: journeys, error: journeyError } = await supabase
    .from('journeys')
    .select(`
      id, title, mood_from, mood_to, activity,
      duration_min, saves_count,
      journey_tracks (
        stage_key, position,
        tracks (
          id, title, genre, artist_id, duration_sec, cover_url, audio_url,
          artists (name)
        )
      )
    `)
    .eq('is_public', true)
    .is('deleted_at', null)
    .order('saves_count', { ascending: false });

  if (journeyError) {
    console.error('Discover journey query failed:', journeyError.message);
    return res.status(500).json({
      success: false,
      message: 'Không thể tải lộ trình công khai từ Supabase.',
    });
  }
  const journeyRows = (journeys ?? []) as unknown as JourneyRow[];
  const { data: playCounts, error: playCountError } = await supabase.rpc(
    'get_public_journey_play_counts'
  );

  if (playCountError) {
    console.error('Discover play-count query failed:', playCountError.message);
    return res.status(500).json({
      success: false,
      message:
        'Không thể tải lượt nghe. Hãy áp dụng backend/supabase/analytics_functions.sql.',
    });
  }

  const counts = new Map(
    ((playCounts ?? []) as PlayCountRow[]).map((row) => [
      row.journey_id,
      Number(row.play_count),
    ])
  );
  let results = journeyRows.map((journey) => ({
    ...journey,
    play_count: counts.get(journey.id) ?? 0,
    journey_tracks: [...(journey.journey_tracks ?? [])].sort(
      (a, b) => a.position - b.position
    ),
  }));

  if (activity) {
    results = results.filter(
      (journey) => matchesActivity(journey.activity, activity)
    );
  }
  if (moodTo) {
    results = results.filter((journey) =>
      matchesMood(journey.mood_to, moodTo)
    );
  }
  if (query) {
    results = results.filter((journey) => matchesSearch(journey, query));
  }

  results.sort(
    (a, b) =>
      b.play_count - a.play_count ||
      (b.saves_count ?? 0) - (a.saves_count ?? 0)
  );

  return res.json({
    success: true,
    data: results,
    total: results.length,
  });
});

router.use(
  (
    error: unknown,
    _req: Request,
    res: Response,
    next: NextFunction
  ) => {
    if (res.headersSent) return next(error);
    console.error('Discover request failed:', error);
    return res.status(500).json({
      success: false,
      message: 'Đã xảy ra lỗi khi tải dữ liệu Khám phá.',
    });
  }
);

export default router;
