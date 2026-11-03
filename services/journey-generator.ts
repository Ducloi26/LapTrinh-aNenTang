import {
  Mood,
  Track,
  STAGE_TEMPLATES,
  TRACK_POOL,
  ACTIVITIES,
  StageTemplate,
  moodById,
} from '@/constants/moodflow';
import { normalizeMoodId } from '@/utils/matchScore';

export interface Stage {
  key: string;
  emoji: string;
  title: string;
  range: string;
  startMin: number;
  endMin: number;
  tracks: Track[];
}

export interface Journey {
  stages: Stage[];
  totalMin: number;
}

export function pickTemplate(goalId: string): StageTemplate[] {
  if (goalId === 'focus') return STAGE_TEMPLATES.toFocus;
  if (goalId === 'calm' || goalId === 'sad') return STAGE_TEMPLATES.toCalm;
  if (goalId === 'energetic') return STAGE_TEMPLATES.toEnergetic;
  if (goalId === 'romantic') return STAGE_TEMPLATES.toRomantic;
  return STAGE_TEMPLATES.toFocus;
}

export function fmtMin(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h > 0) return `${h} giờ ${m > 0 ? m + ' phút' : ''}`.trim();
  return `${m} phút`;
}

export function reasonFor(track: Track, activity: string, moodFrom: Mood, moodTo: Mood): string {
  const act = ACTIVITIES.find((a) => a.id === activity);
  const options = [
    `Được đề xuất vì bạn thường nghe ${track.genre} và hiện tại muốn ${moodTo.label.toLowerCase()}.`,
    `Phù hợp với giai đoạn hiện tại của hành trình từ ${moodFrom.label.toLowerCase()}.`,
    act ? `Nhịp độ vừa phải, hợp với lúc bạn đang ${act.label.toLowerCase()}.` : `Nhịp độ phù hợp với trạng thái hiện tại.`,
  ];
  return options[(track.title.length + track.energy) % options.length];
}

export function generateJourney(params: {
  moodFrom: Mood;
  moodTo: Mood;
  activity: string;
  duration: number;
}): Journey {
  const { moodFrom, moodTo, activity, duration } = params;
  const template = pickTemplate(moodTo.id);
  let t = 0;

  const stages: Stage[] = template.map((tpl, i) => {
    const stageMin = Math.max(4, Math.round(duration * tpl.share));
    const start = t;
    t += stageMin;
    const pool = TRACK_POOL[tpl.pool] || TRACK_POOL.calmdown;
    const trackCount = Math.max(1, Math.round(stageMin / 20));

    const tracks: Track[] = Array.from({ length: Math.min(trackCount, pool.length) }, (_, idx) => {
      const base = pool[idx % pool.length];
      return {
        ...base,
        mood: i === 0 ? moodFrom.label : moodTo.label,
        reason: reasonFor(base, activity, moodFrom, moodTo),
      };
    });

    return {
      key: tpl.key,
      emoji: tpl.emoji,
      title: tpl.title,
      range: `${fmtMin(start)} – ${fmtMin(t)}`,
      startMin: start,
      endMin: t,
      tracks,
    };
  });

  return { stages, totalMin: t };
}

/**
 * Chuyển đổi một lộ trình DiscoverJourney từ Supabase / Backend thành đối tượng Journey
 * để phát nhạc và hiển thị chi tiết trong JourneyPage.
 */
interface JourneyTrackDetails {
  title: string;
  genre?: string | null;
  duration_sec?: number | null;
  cover_url?: string | null;
  energy?: number | null;
  artists?: { name?: string } | { name?: string }[] | null;
  artist?: { name?: string } | { name?: string }[] | null;
}

interface JourneyDetails {
  title: string;
  mood_from: string | null;
  mood_to: string | null;
  activity: string | null;
  duration_min: number | null;
  journey_tracks?: {
    stage_key?: string | null;
    position?: number;
    tracks: JourneyTrackDetails | null;
  }[] | null;
}

export function adaptDiscoverJourney(discoverJourney: JourneyDetails): Journey {
  const normTo = normalizeMoodId(discoverJourney.mood_to);
  const toMood = moodById(normTo || 'focus');
  const duration = discoverJourney.duration_min ?? 0;

  const rows = [...(discoverJourney.journey_tracks ?? [])]
    .filter((row) => row.tracks)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const template = pickTemplate(toMood.id);
  const groupedTracks = new Map<string, Track[]>();

  for (const row of rows) {
    const rawTrack = row.tracks;
    if (!rawTrack) continue;

    const stageKey = row.stage_key || 'journey';
    const artists = rawTrack.artists ?? rawTrack.artist;
    const artistName = Array.isArray(artists)
      ? artists[0]?.name
      : artists?.name;
    const durationSec = rawTrack.duration_sec ?? 0;
    const track: Track = {
      title: rawTrack.title,
      artist: artistName ?? 'Chưa rõ nghệ sĩ',
      genre: rawTrack.genre ?? 'Chưa rõ thể loại',
      energy: rawTrack.energy ?? 50,
      duration: `${Math.floor(durationSec / 60)}:${String(
        durationSec % 60
      ).padStart(2, '0')}`,
      cover: rawTrack.cover_url ?? '',
      mood: toMood.label,
      reason: `Thuộc lộ trình: ${discoverJourney.title}`,
    };

    groupedTracks.set(stageKey, [
      ...(groupedTracks.get(stageKey) ?? []),
      track,
    ]);
  }

  const templateByKey = new Map(template.map((stage) => [stage.key, stage]));
  const stageKeys = [...groupedTracks.keys()];
  const totalShare = stageKeys.reduce(
    (sum, key) => sum + (templateByKey.get(key)?.share ?? 1),
    0
  );
  let elapsedMin = 0;

  const stages = stageKeys.map((key, index): Stage => {
    const templateStage = templateByKey.get(key);
    const startMin = elapsedMin;
    const stageMin =
      index === stageKeys.length - 1
        ? duration - elapsedMin
        : Math.round(
            duration *
              (templateStage?.share ?? 1) /
              Math.max(totalShare, 1)
          );
    elapsedMin += stageMin;

    return {
      key,
      emoji: templateStage?.emoji ?? '🎵',
      title: templateStage?.title ?? key,
      range: `${fmtMin(startMin)} – ${fmtMin(elapsedMin)}`,
      startMin,
      endMin: elapsedMin,
      tracks: groupedTracks.get(key) ?? [],
    };
  });

  return { stages, totalMin: duration };
}
