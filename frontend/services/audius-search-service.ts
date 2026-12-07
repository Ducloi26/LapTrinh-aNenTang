import type { Track } from '@/constants/moodflow';
import { getBackendSession } from './backend-session';
export interface AudiusTrack {
  sourceId: string; title: string; artist: string; audioUrl: string; cover: string;
  durationSec: number; genre: string; genreGroupIds?: string[]; shareUrl: string; licenseUrl: string;
}

type AudiusSongs = {
  data: AudiusTrack[]; nextOffset: number | null; total?: number; testMode: boolean;
};

async function readAudius<T>(route: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:5000'}/api/audius${route}`, { signal });
  let result;
  try { result = await response.json(); } catch { throw new Error('Chưa có tìm kiếm Audius. Hãy khởi động lại backend.'); }
  if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || 'Không tìm được nhạc Audius.');
  return result;
}

export function searchAudius(query: string, offset = 0, group = 'all', signal?: AbortSignal): Promise<AudiusSongs> {
  return readAudius(`/search?q=${encodeURIComponent(query)}&offset=${offset}&group=${encodeURIComponent(group)}`, signal);
}

export function getAudiusGenreGroupTracks(group: string, offset = 0, signal?: AbortSignal): Promise<AudiusSongs> {
  return readAudius(`/genre-groups/${encodeURIComponent(group)}?offset=${offset}`, signal);
}
export function audiusToTrack(song: AudiusTrack): Track {
  const sec = Math.max(0, Math.floor(song.durationSec));
  // Audius IDs are not public.tracks UUIDs: never submit them as database IDs.
  return { audiusSourceId: song.sourceId, title: song.title, artist: song.artist, cover: song.cover, audioUrl: song.audioUrl,
    duration: `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, genre: song.genre, energy: 50 };
}

export async function prepareAudiusTrack(track: Track): Promise<Track> {
  if (!track.audiusSourceId) return track;
  const session = getBackendSession();
  if (!session) throw new Error('Đăng nhập MoodFlow để thêm bài Audius vào kho và lưu lịch sử.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${process.env.EXPO_PUBLIC_BACKEND_URL || 'http://localhost:5000'}/api/audius/tracks/${encodeURIComponent(track.audiusSourceId)}/import`, {
      method:'POST', headers:{Authorization:`Bearer ${session.token}`},
      signal: controller.signal,
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || 'Không lưu được bài Audius.');
    return {...track,...result.data};
  } finally { clearTimeout(timeout); }
}
