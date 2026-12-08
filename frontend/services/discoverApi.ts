export interface DiscoverTrack {
  id: string;
  title: string;
  genre: string | null;
  artist_id: string | null;
  duration_sec?: number | null;
  cover_url?: string | null;
  audio_url?: string | null;
  energy?: number | null;
  artists?: {
    name?: string;
  } | {
    name?: string;
  }[] | null;
}

export interface DiscoverJourneyTrack {
  stage_key: string;
  position: number;
  tracks: DiscoverTrack | null;
}

export interface DiscoverJourney {
  id: string;
  title: string;
  mood_from: string | null;
  mood_to: string | null;
  activity: string | null;
  duration_min: number | null;
  saves_count: number | null;
  play_count: number;
  description?: string | null;
  journey_tracks: DiscoverJourneyTrack[];
}

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export async function getDiscoverJourneys(params?: {
  q?: string;
  activity?: string;
  mood_to?: string;
}, signal?: AbortSignal): Promise<DiscoverJourney[]> {
  const searchParams = new URLSearchParams();
  if (params?.q?.trim()) searchParams.set('q', params.q.trim());
  if (params?.activity) searchParams.set('activity', params.activity);
  if (params?.mood_to) searchParams.set('mood_to', params.mood_to);

  const queryString = searchParams.toString();
  const response = await fetch(
    `${API_BASE_URL}/api/discover${queryString ? `?${queryString}` : ''}`,
    { signal }
  );
  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      result?.message ?? `Không thể tải lộ trình (HTTP ${response.status}).`
    );
  }
  if (!Array.isArray(result?.data)) {
    throw new Error('Dữ liệu lộ trình từ máy chủ không hợp lệ.');
  }

  return result.data as DiscoverJourney[];
}
