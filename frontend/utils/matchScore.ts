/**
 * MoodFlow - matchScore & formatCount Utilities
 * Tính toán độ tương thích (Match Score) theo thuật toán quy tắc (Rule-based, không dùng AI)
 * và định dạng hiển thị số lượt nghe.
 */

import type { DiscoverJourney } from '@/services/discoverApi';

export interface UserPreferences {
  moodFrom?: string | null;
  moodTo?: string | null;
  activity?: string | null;
  topMoodId?: string | null;
  topGenre?: string | null;
  favoriteGenres?: string[];
}

/**
 * Định dạng số lượt nghe theo quy chuẩn K / M.
 * Ví dụ: 850 -> "850", 1200 -> "1.2K", 45000 -> "45K", 1500000 -> "1.5M"
 */
export function formatCount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value) || value <= 0) return '0';

  if (value >= 1_000_000) {
    const formatted = (value / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}M`;
  }

  if (value >= 1_000) {
    const formatted = (value / 1_000).toFixed(1).replace(/\.0$/, '');
    return `${formatted}K`;
  }

  return value.toLocaleString('vi-VN');
}

/**
 * Chuẩn hóa mã mood về cùng một họ để so khớp độ tương thích
 */
export function normalizeMoodId(mood: string | null | undefined): string {
  if (!mood) return '';
  const m = mood.toLowerCase().trim();

  if (m === 'deep_focus' || m === 'focus') return 'focus';
  if (m === 'calm_unwind' || m === 'calm' || m === 'heartbreak_healing') return 'calm';
  if (m === 'energy_boost' || m === 'energetic') return 'energetic';
  if (m === 'creative_spark' || m === 'dreamy' || m === 'night_serenade') return 'dreamy';
  if (m === 'melancholy_chill' || m === 'sad') return 'sad';
  if (m === 'euphoric_bliss' || m === 'happy') return 'happy';
  if (m === 'anxious') return 'anxious';
  if (m === 'romantic') return 'romantic';

  return m;
}

/**
 * Chuẩn hóa mã hoạt động về nhóm tương đồng
 */
export function normalizeActivity(act: string | null | undefined): string {
  if (!act) return '';
  const a = act.toLowerCase().trim();

  if (a === 'deep_work' || a === 'work' || a === 'coding' || a === 'study') return 'work';
  if (a === 'meditation' || a === 'relax' || a === 'walking') return 'relax';
  if (a === 'sleep') return 'sleep';
  if (a === 'workout' || a === 'running') return 'workout';
  if (a === 'driving' || a === 'gaming') return 'drive_game';

  return a;
}

// Bảng quan hệ bổ trợ giữa các mood
const COMPATIBLE_MOOD_PAIRS: Record<string, string[]> = {
  focus: ['calm', 'dreamy'],
  calm: ['focus', 'dreamy', 'sad'],
  energetic: ['happy', 'focus'],
  dreamy: ['calm', 'romantic', 'focus'],
  romantic: ['dreamy', 'happy', 'calm'],
  happy: ['energetic', 'romantic'],
  sad: ['calm', 'dreamy'],
  anxious: ['calm', 'focus'],
};

/**
 * Tính điểm tương thích (Match Score) giữa người dùng và lộ trình.
 * Quy tắc tính điểm minh bạch, có trọng số, KHÔNG dùng AI:
 * - Trọng số 1: Mục tiêu cảm xúc (Mood To) - 40% (Tối đa 40 điểm)
 * - Trọng số 2: Hoạt động (Activity) - 25% (Tối đa 25 điểm)
 * - Trọng số 3: Trạng thái bắt đầu (Mood From) - 20% (Tối đa 20 điểm)
 * - Trọng số 4: Thể loại nhạc & Gu cá nhân - 15% (Tối đa 15 điểm)
 *
 * Khi không có sở thích để đối chiếu, trả null thay vì gán điểm tương thích giả.
 */
export function matchScore(
  user: UserPreferences | null | undefined,
  journey: DiscoverJourney
): number | null {
  const journeyMoodTo = normalizeMoodId(journey.mood_to);
  const journeyMoodFrom = normalizeMoodId(journey.mood_from);
  const journeyActivity = normalizeActivity(journey.activity);

  const userMoodTo = normalizeMoodId(user?.moodTo || user?.topMoodId);
  const userMoodFrom = normalizeMoodId(user?.moodFrom);
  const userActivity = normalizeActivity(user?.activity);

  const userTopGenre = user?.topGenre?.toLowerCase();
  const userFavorites = (user?.favoriteGenres ?? []).map((g) => g.toLowerCase());
  if (
    !userMoodTo &&
    !userMoodFrom &&
    !userActivity &&
    !userTopGenre &&
    userFavorites.length === 0
  ) {
    return null;
  }

  let totalScore = 0;

  // 1. Mood To Match (40 điểm)
  if (userMoodTo && journeyMoodTo) {
    if (userMoodTo === journeyMoodTo) {
      totalScore += 40;
    } else if (COMPATIBLE_MOOD_PAIRS[userMoodTo]?.includes(journeyMoodTo)) {
      totalScore += 26;
    } else {
      totalScore += 12;
    }
  } else {
    // Không có user mood to -> điểm trung bình khá
    totalScore += 24;
  }

  // 2. Activity Match (25 điểm)
  if (userActivity && journeyActivity) {
    if (userActivity === journeyActivity) {
      totalScore += 25;
    } else if (
      (userActivity === 'work' && journeyActivity === 'relax') ||
      (userActivity === 'relax' && journeyActivity === 'sleep')
    ) {
      totalScore += 16;
    } else {
      totalScore += 8;
    }
  } else {
    totalScore += 16;
  }

  // 3. Mood From Match (20 điểm)
  if (userMoodFrom && journeyMoodFrom) {
    if (userMoodFrom === journeyMoodFrom) {
      totalScore += 20;
    } else if (COMPATIBLE_MOOD_PAIRS[userMoodFrom]?.includes(journeyMoodFrom)) {
      totalScore += 13;
    } else {
      totalScore += 6;
    }
  } else {
    totalScore += 12;
  }

  // 4. Genre / Music DNA Match (15 điểm)
  const journeyGenres = (journey.journey_tracks ?? [])
    .map((jt) => jt.tracks?.genre?.toLowerCase())
    .filter(Boolean) as string[];

  const hasTopGenreMatch = userTopGenre && journeyGenres.includes(userTopGenre);
  const hasFavGenreMatch = userFavorites.some((g) => journeyGenres.includes(g));

  if (hasTopGenreMatch || hasFavGenreMatch) {
    totalScore += 15;
  } else if (
    journeyGenres.some((g) => ['lo-fi', 'ambient', 'acoustic', 'classical'].includes(g))
  ) {
    totalScore += 10;
  } else {
    totalScore += 7;
  }

  // Đảm bảo phần trăm nằm trong khoảng hợp lý [60..98]
  return Math.max(60, Math.min(98, Math.round(totalScore)));
}
