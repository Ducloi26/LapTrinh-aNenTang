export interface DatabaseTrack {
  id: string;
  title: string;
  genre?: string | null;
  duration_sec?: number | null;
  cover_url?: string | null;
  audio_url?: string | null;
  artist?: { name?: string } | { name?: string }[] | null;
}

export interface FavoriteItem {
  created_at: string;
  track: DatabaseTrack | null;
}

export interface SavedJourneyTrack {
  position: number;
  stage_key: string;
  tracks: DatabaseTrack | null;
}

export interface SavedJourneyItem {
  id: string;
  user_id?: string | null;
  title: string;
  mood_from: string | null;
  mood_to: string | null;
  activity: string | null;
  duration_min: number | null;
  is_public: boolean;
  created_at: string;
  journey_tracks?: SavedJourneyTrack[];
}

export interface HistoryItem {
  id: string | number;
  listened_sec: number;
  completed: boolean;
  played_at: string;
  track: DatabaseTrack | null;
}

export interface MyMusicStats {
  total_hours: number;
  favorite_genre: string | null;
  top_artist: string | null;
  top_mood: string | null;
}

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

async function apiRequest<T>(
  path: string,
  token: string,
  method = 'GET',
  body?: object
): Promise<T> {
  if (!token.trim()) {
    throw new Error('Vui lòng đăng nhập để xem Thư viện của tôi.');
  }

  const response = await fetch(`${API_BASE_URL}/api/my-music${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => null);

  if (!response.ok || !result?.success) {
    throw new Error(
      result?.message ?? `Lỗi API My Music (HTTP ${response.status}).`
    );
  }

  return result.data as T;
}

export function getMyJourneys(token: string): Promise<SavedJourneyItem[]> {
  return apiRequest('/journeys', token);
}

export function renameJourney(
  id: string,
  title: string,
  token: string
): Promise<SavedJourneyItem> {
  return apiRequest(`/journeys/${encodeURIComponent(id)}`, token, 'PATCH', {
    title,
  });
}

export async function deleteJourney(
  id: string,
  token: string
): Promise<void> {
  await apiRequest(
    `/journeys/${encodeURIComponent(id)}`,
    token,
    'DELETE'
  );
}

export function toggleJourneyPublic(
  id: string,
  is_public: boolean,
  token: string
): Promise<SavedJourneyItem> {
  return apiRequest(
    `/journeys/${encodeURIComponent(id)}/public`,
    token,
    'PATCH',
    { is_public }
  );
}

export function getFavorites(token: string): Promise<FavoriteItem[]> {
  return apiRequest('/favorites', token);
}

export async function removeFavorite(
  trackId: string,
  token: string
): Promise<void> {
  await apiRequest(
    `/favorites/${encodeURIComponent(trackId)}`,
    token,
    'DELETE'
  );
}

export function addFavorite(
  trackId: string,
  token: string
): Promise<void> {
  return apiRequest(
    `/favorites/${encodeURIComponent(trackId)}`,
    token,
    'POST'
  );
}

export function getHistory(token: string): Promise<HistoryItem[]> {
  return apiRequest('/history', token);
}

export async function clearHistory(token: string): Promise<void> {
  await apiRequest('/history', token, 'DELETE');
}

export function getMyMusicStats(token: string): Promise<MyMusicStats> {
  return apiRequest('/stats', token);
}
