import {
  Mood,
  Track,
  JOURNEY_4_STAGES,
  TRACK_POOL,
  ACTIVITIES,
  ActivityId,
  DurationMinutes,
  StageKey,
} from '@/constants/moodflow';
import type { DNARecommendationPreferences } from '@/services/dna-service';
import type { MusicPreferences } from './ai-prompt-parser';
import { compareAssistantTracks, isInstrumentalTrack, selectionKey } from './track-selection';

export interface Stage {
  key: StageKey;
  emoji: string;
  title: string;
  subtitle: string;
  range: string;
  startMin: number;
  endMin: number;
  tracks: Track[];
}

export interface Journey {
  id?: string;
  title?: string;
  moodFromId?: string;
  moodToId?: string;
  stages: Stage[];
  totalMin: number;
  actualSeconds?: number;
  timingMode?: 'recordings';
  moodFrom: Mood;
  moodTo: Mood;
  activityLabel: string;
  activityId?: ActivityId;
  saveStatus?: 'saving' | 'saved' | 'error';
  saveError?: string;
  isPublic?: boolean;
  shareVersion?: number;
}

export function fmtMin(total: number): string {
  const totalSeconds = Math.round(total * 60);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return [h && `${h} giờ`, m && `${m} phút`, s && `${s} giây`]
    .filter(Boolean).join(' ') || '0 phút';
}

/**
 * Thuật toán sinh lý do đề xuất cá nhân hóa dựa trên tâm trạng & hoạt động
 */
export function reasonFor(
  track: Track,
  activityId: ActivityId,
  moodFrom: Mood,
  moodTo: Mood,
  stageIndex: number
): string {
  const act = ACTIVITIES.find((a) => a.id === activityId);
  const actText = act ? act.label.toLowerCase() : 'hoạt động';

  switch (stageIndex) {
    case 0:
      return `Đồng điệu với tâm trạng ban đầu (${moodFrom.label.toLowerCase()}), giúp xoa dịu và lắng đọng cảm xúc.`;
    case 1:
      return `Nhịp điệu chuyển tiếp êm dịu, chuẩn bị năng lượng phù hợp cho lúc bạn đang ${actText}.`;
    case 2:
      return `Kích hoạt nhịp sinh học tích cực, nâng dần trạng thái tiến về ${moodTo.label.toLowerCase()}.`;
    case 3:
      return `Neo giữ trạng thái tối ưu đỉnh cao, giúp duy trì sự bình an và tập trung sâu.`;
    default:
      return `Được đề xuất khoa học để hỗ trợ tâm trí bạn đạt hiệu quả cao nhất.`;
  }
}

/**
 * Thuật toán tạo hành trình âm nhạc khoa học 4 giai đoạn chuẩn mực
 * 1. Khởi đầu & Thấu cảm (Acknowledge - 20%)
 * 2. Chuyển tiếp (Transition - 30%)
 * 3. Nâng đỡ (Elevate - 30%)
 * 4. Thăng hoa & An định (Transcendence - 20%)
 */
export function generateJourney(params: {
  moodFrom: Mood;
  moodTo: Mood;
  activity: ActivityId;
  duration: DurationMinutes;
  tracks?: Track[];
  trackPool?: Record<string, Track[]>;
  preferences?: DNARecommendationPreferences;
  recentTrackIds?: string[];
  assistantMusic?: MusicPreferences;
  random?: () => number;
}): Journey {
  const { moodFrom, moodTo, activity, duration, trackPool = TRACK_POOL, preferences, assistantMusic,
    recentTrackIds = [], random = Math.random } = params;
  const totalSeconds = duration * 60;
  const activityConfig = ACTIVITIES.find((item) => item.id === activity)!;
  const catalog = params.tracks?.filter((track) => track.id);
  const matching = catalog?.filter((track) => track.bpm !== undefined
    && track.bpm >= activityConfig.bpmRange[0] && track.bpm <= activityConfig.bpmRange[1]);
  const hasCustomizedPreferences =
    preferences !== undefined &&
    (preferences.energyOffset !== 0 ||
      preferences.tempoOffset !== 0 ||
      preferences.vocalPreference !== 50);
  let t = 0;
  const used = new Set<string>();
  const recent = new Set(recentTrackIds);

  const stages: Stage[] = JOURNEY_4_STAGES.map((tpl, i) => {
    const stageSeconds = i === JOURNEY_4_STAGES.length - 1
      ? totalSeconds - t
      : Math.round(totalSeconds * tpl.share);
    const stageMin = stageSeconds / 60;
    const start = t;
    t += stageSeconds;
    const source = catalog?.length
      ? (matching?.length && !assistantMusic?.tempo && !assistantMusic?.instrumental ? matching : catalog)
      : trackPool[tpl.pool]?.length ? trackPool[tpl.pool] : Object.values(trackPool).flat();
    const pool = [...new Map(source.map(track => [selectionKey(track), track])).values()];
    
    // Mỗi giai đoạn chọn từ 1 đến 2 bài hát phù hợp thời lượng
    const trackCount = Math.min(pool.length, Math.max(1, Math.round(stageMin / 10)));

    const stageProgress = assistantMusic ? [0, 0.35, 0.75, 1][i] : i / Math.max(JOURNEY_4_STAGES.length - 1, 1);
    const targetEnergy = Math.min(100, Math.max(0,
      moodFrom.targetEnergy +
      (moodTo.targetEnergy - moodFrom.targetEnergy) * stageProgress +
      (preferences?.energyOffset ?? 0)
    ));
    const targetTempo = Math.min(
      160,
      Math.max(40, 60 + targetEnergy * 0.7 + (preferences?.tempoOffset ?? 0))
    );
    const rankedPool = pool.map(track => ({ track,
      used: Number(used.has(selectionKey(track))),
      recent: Number(recent.has(selectionKey(track))),
      score: hasCustomizedPreferences && preferences
        ? preferenceScore(track, targetEnergy, targetTempo, preferences)
        : catalog?.length ? -Math.abs(track.energy - targetEnergy) : 0,
      tie: random(),
    })).sort((a, b) => a.used - b.used
      || (assistantMusic ? compareAssistantTracks(a.track, b.track, assistantMusic) : 0)
      || a.recent - b.recent || b.score - a.score || a.tie - b.tie)
      .map(({ track }) => track);

    const tracks: Track[] = Array.from({ length: trackCount }, (_, idx) => {
      const base = rankedPool[idx % rankedPool.length];
      used.add(selectionKey(base));
      return {
        ...base,
        mood: i === 0 ? moodFrom.label : moodTo.label,
        reason: assistantMusic
          ? [`${base.genre}${base.bpm !== undefined ? ` · ${base.bpm} BPM` : ''}.`,
            `Năng lượng ${base.energy}/100, mục tiêu chặng ${Math.round(targetEnergy)}/100.`,
            assistantMusic.instrumental && (isInstrumentalTrack(base) ? 'Bản không lời.' : 'Chưa xác nhận đây là bản không lời.'),
          ].filter(Boolean).join(' ')
          : base.psychologicalEffect
          ? `[Tác dụng: ${base.psychologicalEffect}] - ${reasonFor(base, activity, moodFrom, moodTo, i)}`
          : reasonFor(base, activity, moodFrom, moodTo, i),
      };
    });

    return {
      key: tpl.key,
      emoji: tpl.emoji,
      title: tpl.title,
      subtitle: tpl.subtitle,
      range: `${fmtMin(start / 60)} – ${fmtMin(t / 60)}`,
      startMin: start / 60,
      endMin: t / 60,
      tracks,
    };
  });

  const act = ACTIVITIES.find((a) => a.id === activity);

  return {
    moodFromId: moodFrom.id,
    moodToId: moodTo.id,
    stages,
    totalMin: t / 60,
    moodFrom,
    moodTo,
    activityLabel: act ? act.label : 'Tự do',
    activityId: activity,
  };
}

function preferenceScore(
  track: Track,
  targetEnergy: number,
  targetTempo: number,
  preferences: DNARecommendationPreferences
): number {
  const energyMatch = 1 - Math.min(1, Math.abs(track.energy - targetEnergy) / 100);
  const tempoMatch =
    track.bpm === undefined
      ? 0.5
      : 1 - Math.min(1, Math.abs(track.bpm - targetTempo) / 120);
  const vocalMatch =
    track.vocal === undefined
      ? 0.5
      : 1 -
        Math.abs((track.vocal ? 100 : 0) - preferences.vocalPreference) / 100;

  return energyMatch * 0.3 + tempoMatch * 0.25 + vocalMatch * 0.45;
}
