// These describe the user's listening session, not an intrinsic property of a song.
export function normalizeMoodId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const aliases: Record<string, string> = {
    anxious: 'heartbreak_healing', calm: 'calm_unwind', focus: 'deep_focus',
    energetic: 'energy_boost', dreamy: 'night_serenade', romantic: 'creative_spark',
    happy: 'euphoric_bliss', sad: 'melancholy_chill',
  };
  const id = value.trim().toLowerCase();
  const normalized = aliases[id] ?? id;
  return [
    'deep_focus', 'calm_unwind', 'energy_boost', 'heartbreak_healing',
    'creative_spark', 'melancholy_chill', 'euphoric_bliss', 'night_serenade',
  ].includes(normalized) ? normalized : null;
}

export function normalizeActivityId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const key = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .trim().toLowerCase().replace(/đ/g, 'd').replace(/[\s-]+/g, '_');
  const aliases: Record<string, string> = {
    deep_work: 'deep_work', lam_viec_sau: 'deep_work',
    meditation: 'meditation', thien_dinh: 'meditation',
    workout: 'workout', tap_luyen: 'workout',
    sleep: 'sleep', giac_ngu: 'sleep',
  };
  return aliases[key] ?? null;
}
