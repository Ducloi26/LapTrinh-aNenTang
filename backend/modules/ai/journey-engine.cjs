const STAGES = ['acknowledge','transition','elevate','transcendence'];
const paths = {
  sleep: ['Thư giãn', 'Chậm dần', 'Tĩnh lặng', 'An định'],
  deep_work: ['Khởi động', 'Tập trung', 'Duy trì', 'Thư giãn'],
  workout: ['Khởi động', 'Tăng tốc', 'Năng lượng cao', 'Hạ nhiệt'],
  meditation: ['Thấu cảm', 'Chuyển tiếp', 'Nâng đỡ', 'An định'],
  healing: ['Đồng cảm', 'Hy vọng', 'Tích cực', 'Bình yên'],
};
const energies = { sleep:[36,26,18,12], deep_work:[35,49,48,30], workout:[54,73,90,50],
  meditation:[32,29,25,18], healing:[27,40,58,29] };
const shares = [0.20, 0.30, 0.30, 0.20];

function trackSeconds(track) {
  const length = track.durationSeconds ?? track.durationSec;
  if (Number.isFinite(length) && length > 0) return Math.round(length);
  if (!/^\d{1,3}:\d{2}$/.test(track.duration || '')) return 0;
  const [minutes, seconds] = track.duration.split(':').map(Number);
  return seconds < 60 ? minutes * 60 + seconds : 0;
}

function createJourneyDraft(tracks, intent, selected = []) {
  const durationMinutes = intent.duration_minutes ?? 30;
  const activity = intent.activity ?? 'meditation';
  const mode = activity === 'meditation' && ['heartbreak_healing','melancholy_chill'].includes(intent.current_mood) ? 'healing' : activity;
  const activityPath = paths[mode] || paths.meditation;
  const energyPath = energies[mode] || energies.meditation;
  const pinned = new Set(selected);
  const unique = new Map();
  for (const track of tracks) {
    if (track.id && !unique.has(track.id) && trackSeconds(track) > 0) unique.set(track.id, track);
  }
  if (unique.size < 4) return null;
  let remaining = [...unique.values()];
  const stages = STAGES.map((key, index) => {
    const target = durationMinutes * 60 * shares[index];
    const slotsToReserve = STAGES.length - index - 1;
    const chosen = [];
    let seconds = 0;
    const distance = track => (Number.isFinite(track.energy) ? Math.abs(track.energy - energyPath[index]) : 20)
      - (pinned.has(track.id) ? 100 : 0);
    while (remaining.length > slotsToReserve && chosen.length < 50) {
      const available = remaining.map((track, rank) => ({ track, score: distance(track) + rank / 4
        + Math.abs(target - seconds - trackSeconds(track)) / 30 }));
      const best = available.reduce((a, b) => (b.score < a.score ? b : a)).track;
      const next = seconds + trackSeconds(best);
      if (chosen.length && Math.abs(target - next) >= Math.abs(target - seconds)) break;
      chosen.push(best);
      seconds = next;
      remaining = remaining.filter(track => track !== best);
    }
    return { key, title: activityPath[index], tracks: chosen };
  });
  return { durationMinutes, actualSeconds: stages.flatMap(stage => stage.tracks).reduce((sum, track) => sum + trackSeconds(track), 0), stages };
}

module.exports = { createJourneyDraft, trackSeconds };
