import type { Track } from '../constants/moodflow';

export function selectionKey(track: Track): string {
  return track.audiusSourceId ? `audius:${track.audiusSourceId}`
    : track.id || track.audioUrl || `${track.artist}/${track.title}`;
}

export function rememberTrack(recent: string[], track: Track): string[] {
  const key = selectionKey(track);
  return [key, ...recent.filter(value => value !== key)].slice(0, 20);
}
