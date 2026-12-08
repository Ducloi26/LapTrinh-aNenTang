import type { Track } from '../constants/moodflow';
import type { MusicPreferences } from './ai-prompt-parser';

export function isInstrumentalTrack(track: Track): boolean {
  return track.vocal === false || (track.vocal === undefined
    && /\binstrumental\b|không lời/i.test(`${track.genre} ${track.artist}`));
}

export function compareAssistantTracks(first: Track, second: Track, preferences: MusicPreferences): number {
  if (preferences.instrumental) {
    const difference = Number(isInstrumentalTrack(second)) - Number(isInstrumentalTrack(first));
    if (difference) return difference;
  }
  if (!preferences.tempo || first.bpm === second.bpm) return 0;
  if (first.bpm === undefined) return 1;
  if (second.bpm === undefined) return -1;
  return preferences.tempo === 'slow' ? first.bpm - second.bpm : second.bpm - first.bpm;
}

export function selectionKey(track: Track): string {
  return track.audiusSourceId ? `audius:${track.audiusSourceId}`
    : track.id || track.audioUrl || `${track.artist}/${track.title}`;
}

export function rememberTrack(recent: string[], track: Track): string[] {
  const key = selectionKey(track);
  return [key, ...recent.filter(value => value !== key)].slice(0, 20);
}
