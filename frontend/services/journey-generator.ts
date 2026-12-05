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
}): Journey {
  const { moodFrom, moodTo, activity, duration, trackPool = TRACK_POOL, preferences } = params;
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

  const stages: Stage[] = JOURNEY_4_STAGES.map((tpl, i) => {
    const stageSeconds = i === JOURNEY_4_STAGES.length - 1
      ? totalSeconds - t
      : Math.round(totalSeconds * tpl.share);
    const stageMin = stageSeconds / 60;
    const start = t;
    t += stageSeconds;
    const baseEnergy = moodFrom.targetEnergy + (moodTo.targetEnergy - moodFrom.targetEnergy) * i / 3;
    const pool = catalog?.length
      ? [...(matching?.length ? matching : catalog)].sort((a, b) => Math.abs(a.energy - baseEnergy) - Math.abs(b.energy - baseEnergy))
      : trackPool[tpl.pool]?.length ? trackPool[tpl.pool] : Object.values(trackPool).flat();
    
    // Mỗi giai đoạn chọn từ 1 đến 2 bài hát phù hợp thời lượng
    const trackCount = Math.min(pool.length, Math.max(1, Math.round(stageMin / 10)));

    const stageProgress = i / Math.max(JOURNEY_4_STAGES.length - 1, 1);
    const targetEnergy = Math.min(100, Math.max(0,
      moodFrom.targetEnergy +
      (moodTo.targetEnergy - moodFrom.targetEnergy) * stageProgress +
      (preferences?.energyOffset ?? 0)
    ));
    const targetTempo = Math.min(
      160,
      Math.max(40, 60 + targetEnergy * 0.7 + (preferences?.tempoOffset ?? 0))
    );
    const rankedPool = hasCustomizedPreferences && preferences
      ? pool
          .map((track) => ({
            track,
            score: preferenceScore(track, targetEnergy, targetTempo, preferences),
          }))
          .sort((first, second) => second.score - first.score)
          .map(({ track }) => track)
      : pool;

    const tracks: Track[] = Array.from({ length: trackCount }, (_, idx) => {
      const base = rankedPool[idx % rankedPool.length];
      return {
        ...base,
        mood: i === 0 ? moodFrom.label : moodTo.label,
        reason: base.psychologicalEffect 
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
