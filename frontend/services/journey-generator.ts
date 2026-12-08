import {
  type Mood,
  moodById,
  type Track,
  JOURNEY_4_STAGES,
  TRACK_POOL,
  ACTIVITIES,
} from '@/constants/moodflow';
import type { MusicPreferences } from './ai-prompt-parser';

export interface Stage {
  key: string;
  emoji: string;
  title: string;
  subtitle: string;
  range: string;
  startMin: number;
  endMin: number;
  tracks: Track[];
}

export interface Journey {
  stages: Stage[];
  totalMin: number;
  moodFrom: Mood;
  moodTo: Mood;
  activityLabel: string;
}

export function fmtMin(total: number): string {
  const h = Math.floor(total / 60);
  const m = Math.round(total % 60);
  if (h > 0) return `${h} giờ ${m > 0 ? m + ' phút' : ''}`.trim();
  return `${m} phút`;
}

/**
 * Thuật toán sinh lý do đề xuất cá nhân hóa dựa trên tâm trạng & hoạt động
 */
export function reasonFor(
  track: Track,
  activityId: string,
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

function isInstrumental(track: Track) {
  return /\binstrumental\b/i.test(track.artist + ' ' + track.genre);
}

function rankAssistantTracks(pool: Track[], energy: number, music: MusicPreferences) {
  return [...pool].sort((a, b) => {
    if (music.instrumental && isInstrumental(a) !== isInstrumental(b)) {
      return Number(isInstrumental(b)) - Number(isInstrumental(a));
    }
    if (music.tempo && a.bpm !== b.bpm) {
      if (a.bpm == null) return 1;
      if (b.bpm == null) return -1;
      return music.tempo === 'slow' ? a.bpm - b.bpm : b.bpm - a.bpm;
    }
    return Math.abs(a.energy - energy) - Math.abs(b.energy - energy);
  });
}

export function generateJourney(params: {
  moodFrom: Mood;
  moodTo: Mood;
  activity: string;
  duration: number;
  assistantMusic?: MusicPreferences;
}): Journey {
  const { moodFrom, moodTo, activity, duration } = params;
  let t = 0;

  let cumulativeShare = 0;
  const stages: Stage[] = JOURNEY_4_STAGES.map((tpl, i) => {
    cumulativeShare += tpl.share;
    const stageEnd = i === JOURNEY_4_STAGES.length - 1 ? duration : Math.round(duration * cumulativeShare);
    const stageMin = stageEnd - t;
    const start = t;
    t += stageMin;
    const stagePool = TRACK_POOL[tpl.pool] || TRACK_POOL.acknowledge;
    // Theo bốn mốc chuyển năng lượng đang hiển thị trong JourneyLine.
    const progress = [0, 0.35, 0.75, 1][i];
    const energy = Math.round(moodFrom.targetEnergy + (moodTo.targetEnergy - moodFrom.targetEnergy) * progress);
    const pool = params.assistantMusic ? rankAssistantTracks(stagePool, energy, params.assistantMusic) : stagePool;
    
    // Mỗi giai đoạn chọn từ 1 đến 2 bài hát phù hợp thời lượng
    const trackCount = Math.max(1, Math.min(pool.length, Math.round(stageMin / 10)));

    const tracks: Track[] = Array.from({ length: trackCount }, (_, idx) => {
      const base = pool[idx % pool.length];
      return {
        ...base,
        mood: i === 0 ? moodFrom.label : moodTo.label,
        reason: params.assistantMusic
          ? `${base.genre}${base.bpm ? ` · ${base.bpm} BPM` : ''}. Năng lượng ${base.energy}/100, mục tiêu chặng ${energy}/100.` +
            (params.assistantMusic.instrumental ? (isInstrumental(base) ? ' Bản không lời.' : ' Chưa có thông tin xác nhận bài này không lời.') : '')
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
      range: `${fmtMin(start)} – ${fmtMin(t)}`,
      startMin: start,
      endMin: t,
      tracks,
    };
  });

  const act = ACTIVITIES.find((a) => a.id === activity);

  return {
    stages,
    totalMin: t,
    moodFrom,
    moodTo,
    activityLabel: act ? act.label : 'Tự do',
  };
}

/** Community shares and library records use the backend's snake_case fields. */
export function restoreJourney(record: {
  mood_from?: string;
  mood_to?: string;
  moodFrom?: Mood | string;
  moodTo?: Mood | string;
  activity?: string;
  activityLabel?: string;
  duration_minutes?: number;
  totalMin?: number;
  stages?: Stage[];
}): Journey {
  const moodId = (value?: Mood | string) => typeof value === 'string' ? value : value?.id;
  const moodFrom = moodById(record.mood_from ?? moodId(record.moodFrom) ?? 'deep_focus');
  const moodTo = moodById(record.mood_to ?? moodId(record.moodTo) ?? 'calm_unwind');
  const activity = record.activityLabel || record.activity || 'deep_work';
  const activityLabel = ACTIVITIES.find(item => item.id === activity)?.label ?? activity;
  const totalMin = record.duration_minutes || record.totalMin || 30;
  const stages = record.stages ?? generateJourney({ moodFrom, moodTo, activity, duration: totalMin }).stages;
  return { moodFrom, moodTo, activityLabel, totalMin, stages };
}
