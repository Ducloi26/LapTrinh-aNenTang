import {
  ActivityId, DURATIONS, DurationMinutes, MoodId,
  isActivityId, isDurationMinutes, isMoodId,
} from '@/constants/moodflow';

export interface AIParsedResult {
  mood: MoodId;
  activity: ActivityId;
  goal: MoodId;
  duration: DurationMinutes;
}

function limitPrompt(text: string): string {
  const limited = text.slice(0, 1000);
  return /[\uD800-\uDBFF]$/.test(limited) ? limited.slice(0, -1) : limited;
}

function parseDuration(text: string): DurationMinutes {
  const tokens = Array.from(text.matchAll(/(?:^|[^\p{L}\p{N}_.+\-])([+\-]?\d[\d.,]*)\s*(tiếng|giờ|phút)(?!\p{L})/gu));
  const token = tokens.find((match) => match[2] !== 'phút') ?? tokens[0];
  if (!token || !/^\+?\d{1,4}(?:[.,]\d{1,2})?$/.test(token[1])) return 60;

  const minutes = Number(token[1].replace(',', '.')) * (token[2] === 'phút' ? 1 : 60);
  if (!Number.isFinite(minutes) || minutes <= 0) return 60;

  return DURATIONS.reduce((nearest, option) =>
    Math.abs(option.id - minutes) <= Math.abs(nearest - minutes) ? option.id : nearest,
  DURATIONS[0].id);
}

function normalizePrompt(text: unknown): string {
  return typeof text === 'string'
    ? limitPrompt(limitPrompt(text).normalize('NFC')).trim().toLowerCase().replace(/\s+/g, ' ')
    : '';
}

export function parseMusicRequest(text: string, currentMood: MoodId): AIParsedResult | null {
  const normalized = normalizePrompt(text).normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  const context = /\b(nhac|bai hat|bai nao|playlist|journey|hanh trinh|nghe|met|cang thang|ap luc|that tinh|chia tay|tan vo|buon|vui|chill|sang tao|tap trung|hoc|lam viec|thu gian|lang man|dem khuya|ngu|thien|meditation|chay|gym|the duc|tap luyen|nang luong)\b/;
  return context.test(normalized) ? parsePrompt(text, currentMood) : null;
}

export function parsePrompt(text: unknown, defaultMood: MoodId = 'heartbreak_healing'): AIParsedResult {
  const t = normalizePrompt(text);
  const matches = (...words: string[]) => words.some((word) => t.includes(word));

  let mood: MoodId = defaultMood;
  if (matches('thất tình', 'that tinh', 'chia tay', 'tan vỡ', 'tan vo')) mood = 'heartbreak_healing';
  else if (matches('mệt', 'căng thẳng', 'áp lực', 'chill', 'nghỉ')) mood = 'calm_unwind';
  else if (matches('buồn')) mood = 'melancholy_chill';
  else if (matches('vui')) mood = 'euphoric_bliss';
  else if (matches('hào hứng', 'phấn khích')) mood = 'energy_boost';
  else if (matches('sáng tạo')) mood = 'creative_spark';
  else if (matches('đêm khuya')) mood = 'night_serenade';
  else if (matches('tập trung')) mood = 'deep_focus';

  let activity: ActivityId = 'deep_work';
  if (matches('thiền', 'meditation')) activity = 'meditation';
  else if (matches('ngủ', 'de ngu', 'di ngu', 'giac ngu')) activity = 'sleep';
  else if (matches('chạy', 'gym', 'thể dục', 'tập luyện')) activity = 'workout';

  let goal: MoodId = 'deep_focus';
  if (matches('tập trung')) goal = 'deep_focus';
  else if (activity === 'sleep' || matches('bình tĩnh', 'thư giãn')) goal = 'calm_unwind';
  else if (matches('năng lượng')) goal = 'energy_boost';
  else if (matches('lãng mạn', 'yêu')) goal = 'night_serenade';

  const duration = parseDuration(t);
  if (!isMoodId(mood) || !isMoodId(goal) || !isActivityId(activity) || !isDurationMinutes(duration)) {
    throw new Error('Lựa chọn không hợp lệ.');
  }
  return { mood, activity, goal, duration };
}
