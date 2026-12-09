import type { ActivityId, MoodId, StageKey, Track } from '@/constants/moodflow';
import { ApiError, request } from './api-client';

export interface HybridIntent {
  intent: 'recommend' | 'similar' | 'journey' | 'replace' | 'clarify';
  current_mood: MoodId | null;
  target_mood: MoodId | null;
  activity: ActivityId | null;
  goal: string | null;
  duration_minutes: number | null;
  song_count: number | null;
  preferred_artists: string[];
  excluded_artists: string[];
  preferred_genres: string[];
  excluded_genres: string[];
  reference_songs: string[];
  mood_tags: string[];
  bpm_min: number | null;
  bpm_max: number | null;
  energy_min: number | null;
  energy_max: number | null;
  release_year_min: number | null;
  release_year_max: number | null;
  instrumental: boolean | null;
  trending_only: boolean;
  confidence: number;
  needs_clarification: boolean;
  clarification_question: string | null;
  response_message: string | null;
}

export type RemoteAiProvider = 'cloudflare' | 'gemini' | 'groq';
export type AiProvider = RemoteAiProvider | 'rule_based';
export type AssistantAction = 'replace' | 'similar' | 'more' | 'journey' | 'relax';
export type AssistantFeedback = 'like' | 'dislike';

export interface HybridResponse {
  conversationId: string;
  intent: HybridIntent;
  tracks: Track[];
  provider: AiProvider;
  message: string;
  unavailable?: boolean | string | string[];
  canRelax?: boolean;
  relaxLabel?: string | null;
  journey?: HybridJourneyDraft | null;
}

export interface HybridJourneyDraft {
  durationMinutes: number;
  actualSeconds: number;
  stages: { key: StageKey; title: string; tracks: Track[] }[];
}

export interface HybridJourneySelection {
  durationMinutes: number | null;
  activity: ActivityId | null;
  currentMood: MoodId | null;
  targetMood: MoodId | null;
  trackIds: string[];
}

export interface AssistantPlaylist {
  id: string;
  title: string;
  tracks: Track[];
  createdAt: string;
}

export const AI_PROVIDER_LABELS: Record<AiProvider, string> = {
  cloudflare: 'Cloudflare Workers AI', gemini: 'Google Gemini', groq: 'Groq', rule_based: 'Trợ lý theo quy tắc',
};

export interface ProviderState {
  id: AiProvider;
  model: string | null;
  enabled: boolean;
  configured: boolean;
  status: string;
  cooldownUntil: number | null;
  calls: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
  tokenReports: number;
  quotaRemaining: number | null;
  quotaSource: string | null;
  localRequestsRemaining: number | null;
  averageLatencyMs: number | null;
}

export interface AiAdminStatus {
  enabled: boolean;
  freeOnly: boolean;
  order: AiProvider[];
  providers: ProviderState[];
  stats: {
    requests: number; calls: number; ruleBased: number; cacheHits: number; cacheHitRate: number | null;
    fallbacks: number; errors: number; inputTokens: number; outputTokens: number; tokenReports: number;
    averageLatencyMs: number | null; estimatedCostUSD: number | null;
  };
  recentErrors: { provider: AiProvider; kind: string; at: string }[];
}

export function isHybridUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (
    (error.status === 404 && !error.code) || error.status === 501 || error.code === 'AI_DISABLED' || error.code === 'MISSING_SESSION'
  );
}

export async function askHybridAssistant(input: {
  message: string;
  conversationId?: string;
  action?: AssistantAction;
  trackId?: string;
  selection?: HybridJourneySelection;
}, signal?: AbortSignal): Promise<HybridResponse> {
  const result = await request<HybridResponse>('/ai/assistant', { method: 'POST', body: JSON.stringify(input), signal }, true, 30000);
  if (typeof result.conversationId !== 'string' || !result.conversationId || !result.intent
    || !Array.isArray(result.tracks) || typeof result.message !== 'string') {
    throw new Error('Phản hồi của trợ lý chưa đầy đủ. Vui lòng thử lại.');
  }
  return result;
}

export async function sendAssistantFeedback(conversationId: string, trackId: string, rating: AssistantFeedback, signal?: AbortSignal) {
  const { persisted } = await request<{ persisted: boolean }>('/ai/feedback', {
    method: 'POST', body: JSON.stringify({ conversationId, trackId, rating }), signal,
  });
  return persisted === true;
}

export async function addAssistantFavorite(track: Track, signal?: AbortSignal): Promise<boolean> {
  if (!track.id) throw new Error('Bài hát chưa có ID trong kho nhạc.');
  const { liked } = await request<{ liked: boolean }>('/tracks/like', {
    method: 'POST', body: JSON.stringify({ track: { id: track.id }, liked: true }), signal,
  });
  return liked;
}

export async function listAssistantPlaylists(signal?: AbortSignal): Promise<AssistantPlaylist[]> {
  const { playlists } = await request<{ playlists: AssistantPlaylist[] }>('/ai/playlists', { signal });
  if (!Array.isArray(playlists) || playlists.some(playlist => !playlist?.id || !Array.isArray(playlist.tracks))) {
    throw new Error('Không đọc được playlist đã lưu.');
  }
  return playlists;
}

export async function saveAssistantPlaylist(conversationId: string, title: string, trackIds: string[], signal?: AbortSignal) {
  const { playlist } = await request<{ playlist: AssistantPlaylist }>('/ai/playlists', {
    method: 'POST', body: JSON.stringify({ conversationId, title, trackIds }), signal,
  });
  if (!playlist?.id || !Array.isArray(playlist.tracks)) throw new Error('Không xác nhận được playlist.');
  return playlist;
}

export async function getAiAdminStatus(signal?: AbortSignal): Promise<AiAdminStatus> {
  const { status } = await request<{ status: AiAdminStatus }>('/ai/admin', { signal });
  return status;
}

export async function updateAiAdminSettings(settings: {
  order?: AiProvider[]; enabled?: Partial<Record<RemoteAiProvider, boolean>>;
}, signal?: AbortSignal): Promise<AiAdminStatus> {
  const { status } = await request<{ status: AiAdminStatus }>('/ai/admin', {
    method: 'PATCH', body: JSON.stringify(settings), signal,
  });
  return status;
}

export async function probeAiProvider(provider: RemoteAiProvider, signal?: AbortSignal) {
  const { result } = await request<{ result: { provider: AiProvider; ok: boolean; status: string } }>('/ai/admin/probe', {
    method: 'POST', body: JSON.stringify({ provider }), signal,
  });
  return result;
}
