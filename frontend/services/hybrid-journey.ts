import { ACTIVITIES, ActivityId, JOURNEY_4_STAGES, moodById, Track } from '@/constants/moodflow';
import type { HybridIntent, HybridJourneyDraft } from './hybrid-ai';
import { fmtMin, Journey, Stage } from './journey-generator';

function seconds(track: Track): number {
  if (!/^\d{1,3}:\d{2}$/.test(track.duration)) return 0;
  const [minutes, rest] = track.duration.split(':').map(Number);
  return rest < 60 ? minutes * 60 + rest : 0;
}

export function timeJourneyStages(stages: Stage[]) {
  let time = 0;
  return stages.map(stage => {
    const startMin = time / 60;
    time += stage.tracks.reduce((sum, track) => sum + seconds(track), 0);
    const endMin = time / 60;
    return { ...stage, startMin, endMin, range: `${fmtMin(startMin)} – ${fmtMin(endMin)}` };
  });
}

export function toHybridJourney(draft: HybridJourneyDraft, intent: HybridIntent): Journey {
  if (draft.stages.length !== 4 || draft.stages.some((stage,index) => stage.key !== JOURNEY_4_STAGES[index].key || !stage.tracks.length)) {
    throw new Error('Chưa đủ bài phù hợp để tạo bốn chặng.');
  }
  const from = moodById(intent.current_mood ?? 'calm_unwind');
  const to = moodById(intent.target_mood ?? 'calm_unwind');
  const activityId: ActivityId = intent.activity ?? 'meditation';
  const stages = timeJourneyStages(draft.stages.map((item,index) => ({ ...item, emoji:JOURNEY_4_STAGES[index].emoji,
    subtitle:'', range:'', startMin:0, endMin:0 })));
  return { moodFrom:from, moodTo:to, activityId, activityLabel:ACTIVITIES.find(item=>item.id===activityId)!.label,
    totalMin:draft.durationMinutes, actualSeconds:draft.actualSeconds, timingMode:'recordings', stages };
}
