import { ACTIVITIES, moodById, Track } from '@/constants/moodflow';
import type { AIParsedResult } from './ai-prompt-parser';
import { compareAssistantTracks, selectionKey } from './track-selection';
import { resolveTrackSource } from './track-source';

export function musicReplyText({ activity, mood, goal }: AIParsedResult): string {
  if (activity === 'sleep') {
    return mood === 'heartbreak_healing'
      ? 'Nếu đang buồn vì chuyện tình cảm và muốn dễ ngủ hơn, bạn thử bắt đầu bằng piano hoặc nhạc nền chậm, mở nhỏ vừa đủ nghe nhé.'
      : 'Để thư giãn trước giờ ngủ, bạn thử nghe piano, nhạc không lời hoặc ambient nhẹ ở âm lượng thấp nhé.';
  }
  if (activity === 'meditation') return 'Khi thiền, bạn có thể thử nhạc nền chậm và ít lời để dễ chú ý vào nhịp thở.';
  if (activity === 'workout') return 'Khi tập luyện, bạn thử những bài có nhịp rõ và năng lượng cao để dễ bắt nhịp với động tác.';
  if (goal === 'calm_unwind' || mood === 'heartbreak_healing') return 'Bạn thử nghe vài bài nhẹ nhàng, chẳng hạn acoustic hoặc ballad chậm, rồi chọn bài hợp tâm trạng nhất nhé.';
  if (goal === 'energy_boost') return 'Bạn thử bắt đầu bằng một bài có nhịp nhanh và rõ để tăng năng lượng nhé.';
  return 'Bạn có thể bắt đầu với vài bài có nhịp đều để giữ tập trung khi học hoặc làm việc.';
}

export function recommendMusic({ activity, goal, music }: AIParsedResult, catalog: Track[]): Track[] {
  const isQuiet = activity === 'sleep' || activity === 'meditation' || goal === 'calm_unwind';
  const [minBpm, maxBpm] = ACTIVITIES.find(item => item.id === activity)!.bpmRange;
  const energy = moodById(goal).targetEnergy;
  const seen = new Set<string>();
  const candidates: { track: Track; score: number }[] = [];

  for (const track of catalog) {
    const key = selectionKey(track);
    if (seen.has(key)) continue;
    const fitsBpm = track.bpm !== undefined && track.bpm >= minBpm && track.bpm <= maxBpm;
    const fitsGenre = isQuiet && /ambient|classical|piano|acoustic|không lời|lo[- ]?fi/i.test(track.genre);
    if (isQuiet && !fitsBpm && !fitsGenre && track.energy > 40) continue;
    try { resolveTrackSource(track); } catch { continue; }
    seen.add(key);

    const score = (fitsBpm ? 2 : 0) + (fitsGenre ? 1 : 0) - Math.abs(track.energy - energy) / 100;
    candidates.push({ track, score });
  }
  return candidates.sort((a, b) => compareAssistantTracks(a.track, b.track, music) || b.score - a.score)
    .slice(0, 3).map(({ track }) => track);
}
