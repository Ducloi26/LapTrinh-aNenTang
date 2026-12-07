import { supabase } from '../lib/supabase';
import { Track, TRACK_POOL } from '../constants/moodflow';
import { getSupabaseConfigurationError } from '../lib/supabase-config';

type TrackRow = Record<string, unknown>;
export type CatalogEmbed = Pick<Track, 'title' | 'genre' | 'artist'> & {
  id: string;
  provider: 'youtube' | 'spotify';
  sourceId: string;
};
export interface MusicCatalog {
  tracks: Track[];
  pools: Record<string, Track[]>;
}

function durationLabel(value: unknown): string {
  if (typeof value === 'string' && /^\d+:\d{2}$/.test(value)) return value;
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function sourceLink(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('https://')) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}

export function mapTrackCatalog(rows: TrackRow[]): MusicCatalog {
  const pools: Record<string, Track[]> = {};
  const tracks: Track[] = [];
  for (const row of rows) {
    if (typeof row.audio_url !== 'string' || !row.audio_url.trim()) continue;
    const feature = Array.isArray(row.track_features) ? row.track_features[0] : row.track_features;
    const details = feature && typeof feature === 'object' ? feature as TrackRow : {};
    const artist = Array.isArray(row.artists) ? row.artists[0] : row.artists;
    const artistName = artist && typeof artist === 'object' ? (artist as TrackRow).name : undefined;
    const energyValue = Number(details.energy ?? row.energy ?? 50);
    const energy = Number.isFinite(energyValue) ? Math.max(0, Math.min(100, energyValue)) : 50;
    const track: Track = {
      id: row.id == null ? undefined : String(row.id),
      title: String(row.title || 'Bài hát'),
      artist: String(artistName || row.artist || row.artist_name || 'Nghệ sĩ'),
      genre: String(row.genre || 'Music'),
      duration: durationLabel(row.duration ?? row.duration_seconds ?? row.duration_sec),
      cover: String(row.cover_url || TRACK_POOL.acknowledge[0].cover),
      audioUrl: row.audio_url.trim(),
      sourceUrl: sourceLink(row.source_url),
      audiusSourceId: /^https:\/\/(?:api|discoveryprovider)\.audius\.co\/v1\/tracks\/([a-z0-9]+)\/stream(?:[?#]|$)/i.exec(row.audio_url.trim())?.[1],
      energy,
      bpm: Number(details.bpm ?? row.tempo_bpm ?? row.bpm) || undefined,
    };
    const pool = typeof row.pool_key === 'string' ? row.pool_key : energy < 35 ? 'acknowledge' : energy > 65 ? 'elevate' : 'transition';
    (pools[pool] ??= []).push(track);
    tracks.push(track);
  }
  // Small catalogs may not yet have songs for all journey stages.
  for (const key of Object.keys(TRACK_POOL)) {
    if (!pools[key]?.length) pools[key] = tracks;
  }
  return { tracks, pools };
}

export function describeCatalogError(error: { code?: string; message?: string }, status: number, timedOut = false): string {
  if (timedOut) return 'Kết nối Supabase quá 15 giây. Kiểm tra mạng rồi bấm Tải lại thư viện.';
  if (!status || /failed to fetch|network request failed|fetch failed/i.test(error.message || '')) {
    return 'Không kết nối được Supabase. Kiểm tra mạng, URL dự án trong .env và khởi động lại Expo nếu vừa sửa cấu hình.';
  }
  if (status === 401) {
    if (/expired|jwt/i.test(error.message || '')) return 'Phiên đăng nhập Supabase không hợp lệ hoặc đã hết hạn. Đăng xuất và đăng nhập lại.';
    return 'Supabase từ chối API key. Kiểm tra URL và public API key thuộc cùng dự án trong .env rồi khởi động lại Expo.';
  }
  if (status === 403 || error.code === '42501') return 'Tài khoản hiện tại chưa có quyền SELECT bảng tracks. Kiểm tra quyền đọc và chính sách RLS trên Supabase.';
  if (status === 404 || error.code === 'PGRST205') return 'Không tìm thấy bảng public.tracks trong dự án Supabase đang kết nối. Kiểm tra URL dự án và tên bảng.';
  const code = error.code ? ` (${error.code})` : '';
  return `Không đọc được bảng tracks${code}: ${error.message || `HTTP ${status}`}`;
}

export async function loadMusicCatalog(): Promise<MusicCatalog> {
  const configurationError = getSupabaseConfigurationError(
    process.env.EXPO_PUBLIC_SUPABASE_URL,
    process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  );
  if (configurationError) throw new Error(configurationError);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const pageSize = 500;
    const rows: TrackRow[] = [];
    let table = 'bai_hat';
    let offset = 0;
    for (;;) {
      const columns = table === 'bai_hat'
        ? '*, artists:ca_si(name), track_features:dac_trung_bai_hat(*)'
        : '*, artists(name), track_features(*)';
      const query = supabase.from(table).select(columns);
      if (table === 'bai_hat') query.is('deleted_at', null);
      const { data, error, status } = await query.order('id')
        .range(offset, offset + pageSize - 1).abortSignal(controller.signal);
      if (error && offset === 0 && table === 'bai_hat' &&
          ['42P01', 'PGRST200', 'PGRST205'].includes(error.code)) {
        table = 'tracks';
        continue;
      }
      if (error) throw new Error(describeCatalogError(error, status, controller.signal.aborted));
      if (data) rows.push(...data);
      if (!data || data.length < pageSize) break;
      offset += pageSize;
    }
    const catalog = mapTrackCatalog(rows);
    if (!catalog.tracks.length) throw new Error('Chưa có bài hát có audio_url trong bảng tracks hoặc tài khoản chưa có quyền đọc.');
    return catalog;
  } finally {
    clearTimeout(timeout);
  }
}

export async function loadCatalogEmbeds(signal: AbortSignal): Promise<CatalogEmbed[]> {
  const pageSize = 500;
  const embeds: CatalogEmbed[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from('bai_hat')
      .select('id,title,genre,youtube_video_id,source_url,ca_si(name)')
      .is('deleted_at', null).eq('audio_url', '')
      .order('created_at', { ascending: false }).order('id')
      .range(offset, offset + pageSize - 1).abortSignal(signal);
    if (error) {
      if (['42P01', '42703', 'PGRST204', 'PGRST205'].includes(error.code)) return embeds;
      throw new Error('Không tải được đầy đủ kho nhạc.');
    }
    for (const row of data ?? []) {
      const artist = Array.isArray(row.ca_si) ? row.ca_si[0] : row.ca_si;
      const track = { id: row.id, title: row.title, genre: row.genre, artist: artist?.name ?? 'Nghệ sĩ' };
      if (typeof row.youtube_video_id === 'string' && /^[\w-]{11}$/.test(row.youtube_video_id)) {
        embeds.push({ ...track, provider: 'youtube', sourceId: row.youtube_video_id });
        continue;
      }
      const spotifyId = typeof row.source_url === 'string'
        ? /^https:\/\/open\.spotify\.com\/track\/([a-zA-Z0-9]{22})(?:[?#].*)?$/.exec(row.source_url)?.[1]
        : undefined;
      if (spotifyId) embeds.push({ ...track, provider: 'spotify', sourceId: spotifyId });
    }
    if (!data || data.length < pageSize) return embeds;
  }
}
