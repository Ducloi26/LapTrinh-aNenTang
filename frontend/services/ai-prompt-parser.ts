import type { ActivityId, MoodId } from '@/constants/moodflow';

export const QUICK_PROMPTS = [
  'Hôm nay deadline nhiều quá mệt mỏi',
  'Vừa chia tay người yêu cần yên tĩnh',
] as const;

export interface AIParsedResult {
  mood: MoodId;
  activity: ActivityId;
  goal: MoodId;
  duration: number;
  music: MusicPreferences;
  defaults: ('mood' | 'activity' | 'goal' | 'duration')[];
}

export interface MusicPreferences {
  tempo?: 'slow' | 'fast';
  instrumental?: boolean;
}

type Rules<T> = readonly (readonly [RegExp, T])[];

const moods: Rules<MoodId> = [
  [/\b(chia tay|that tinh|tan vo)\b/, 'heartbreak_healing'],
  [/\b(buon ngu|dem khuya)\b/, 'night_serenade'],
  [/\b(met|buon|chan|cang thang|ap luc|lo lang)\b/, 'melancholy_chill'],
  [/\b(vui|hao hung|hanh phuc)\b/, 'euphoric_bliss'],
  [/\b(chill|binh yen|thu gian|binh tinh|yen tinh)\b/, 'calm_unwind'],
  [/\b(tap trung|nang suat)\b/, 'deep_focus'],
  [/\b(nang luong|tinh tao|bung no)\b/, 'energy_boost'],
  [/\b(sang tao|lang man)\b/, 'creative_spark'],
  [/\b(ngu|dem khuya)\b/, 'night_serenade'],
];

const activities: Rules<ActivityId> = [
  [/\b(chay|gym|the duc|tap luyen)\b/, 'workout'],
  [/\b(ngu)\b/, 'sleep'],
  [/\b(deadline|lam viec|task|code|lap trinh|dev|hoc|on thi)\b/, 'deep_work'],
  [/\b(thien)\b/, 'meditation'],
];

function match<T extends string>(text: string, rules: readonly (readonly [RegExp, T])[]) {
  for (const [pattern, id] of rules) {
    for (const hit of text.matchAll(new RegExp(pattern, 'g'))) {
      const before = text.slice(0, hit.index);
      if (!/\b(?:khong|chang)(?:\s+(?:con|he|thay|cam thay|thich|thich nghe|nghe))?(?:\s+nhac)?\s+$/.test(before)) return id;
    }
  }
}

function durationInMinutes(text: string) {
  const hours = /(?:^|[^\w.,+-])(-?\d+(?:[.,]\d+)?|mot|nua)\s*(?:gio|tieng)\b(?:\s+(ruoi)\b)?/.exec(text);
  const minutes = /(?:^|[^\w.,+-])(-?\d+(?:[.,]\d+)?)\s*phut\b/.exec(text);
  const amount = hours?.[1];
  const hourCount = amount === 'nua' ? 0.5 : amount === 'mot' ? 1 : Number((amount ?? '0').replace(',', '.'));
  const minuteCount = Number((minutes?.[1] ?? '0').replace(',', '.'));
  const total = Math.round(hourCount * 60 + (hours?.[2] ? 30 : 0) + minuteCount);
  return hourCount >= 0 && minuteCount >= 0 && Number.isSafeInteger(total) && total >= 4 ? total : undefined;
}

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const musicContext = (value: string) => fold(value).replace(/\b(?:nhap|xuat|tai|quan)\s+ngu\b/g, ' ');

export function parsePrompt(text: unknown): AIParsedResult {
  const normalized = (typeof text === 'string' ? text.slice(0, 1000) : '').toLowerCase().normalize('NFC');
  // Bỏ ý định bị phủ định, giữ lại vế khẳng định sau dấu câu hoặc từ nối.
  const affirmed = normalized.replace(/\b(?:không|khong|chẳng|chang)\s+(?:muốn|muon|cần|can)\b.*?(?=[,;.!?\n]|(?:^|\s)(?:nhưng|nhung|mà|ma|chỉ muốn|chi muon|chỉ cần|chi can)(?:\s|$)|$)/g, ' ');
  // Tách ý định trước khi bỏ dấu để “làm muộn” không bị hiểu thành “muốn”.
  const intent = /(?:^|[^\p{L}\p{N}_])(?:cần|can|muốn|muon|mong)(?![\p{L}\p{N}_])/u.exec(affirmed);
  const current = musicContext(intent ? affirmed.slice(0, intent.index) : affirmed);
  const target = intent ? musicContext(affirmed.slice(intent.index + intent[0].length)) : '';
  const mood = match(current, moods);
  const activity = match(target, activities) ?? match(current.replace(/\b(?:buon ngu|mat ngu|thieu ngu)\b/g, ' '), activities);
  const goal = /\blay tinh than\b/.test(target) || /^(?:de )?lay tinh than[.!?]*$/.test(current.trim())
    ? 'energy_boost' : match(target, moods);
  const description = fold(affirmed);
  const duration = durationInMinutes(description);
  const tempoRules = [
    [/\b(?:nhip|tiet tau|tempo|nhac) cham\b/, 'slow'],
    [/\b(?:nhip|tiet tau|tempo|nhac) nhanh\b/, 'fast'],
  ] as const;
  const tempo = match(target, tempoRules) ?? match(current, tempoRules);
  const instrumental = match(description, [[/\b(?:khong loi|instrumental)\b/, 'instrumental']]);
  const defaults: AIParsedResult['defaults'] = [];
  if (!mood) defaults.push('mood');
  if (!activity) defaults.push('activity');
  if (!goal) defaults.push('goal');
  if (duration === undefined) defaults.push('duration');
  return {
    mood: mood ?? 'calm_unwind',
    activity: activity ?? 'meditation',
    goal: goal ?? (activity === 'deep_work' ? 'deep_focus' : 'calm_unwind'),
    duration: duration ?? 60,
    music: { tempo, instrumental: !!instrumental },
    defaults,
  };
}

export function parseMusicRequest(text: string, currentMood: MoodId): AIParsedResult | null {
  const parsed = parsePrompt(text);
  if (parsed.defaults.length === 4 && !parsed.music.tempo && !parsed.music.instrumental
    && !/\b(nhac|bai hat|bai nao|playlist|journey|hanh trinh|nghe)\b/.test(fold(text.toLowerCase().slice(0, 1000)))) {
    return null;
  }
  return { ...parsed, mood: parsed.defaults.includes('mood') ? currentMood : parsed.mood };
}
