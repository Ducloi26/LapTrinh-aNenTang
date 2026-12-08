import AsyncStorage from '@react-native-async-storage/async-storage';

export interface PlaybackResume {
  trackId: string;
  position: number;
  duration: number;
}

const keyFor = (owner: string) => `moodflow:playback-resume:${owner}`;

export class PlaybackResumeStore {
  private owner: string | null = null;
  private latest: PlaybackResume | null = null;
  private saved: PlaybackResume | null = null;
  private lastWrite = 0;

  setOwner(owner: string | null) {
    if (owner === this.owner) return false;
    this.flush();
    this.owner = owner;
    this.latest = null;
    this.saved = null;
    this.lastWrite = 0;
    return true;
  }

  async read(): Promise<PlaybackResume | null> {
    if (!this.owner) return null;
    try {
      const value: Partial<PlaybackResume> | null = JSON.parse(await AsyncStorage.getItem(keyFor(this.owner)) ?? 'null');
      if (!value?.trackId || typeof value.trackId !== 'string'
        || typeof value.duration !== 'number' || !Number.isFinite(value.duration) || value.duration <= 0
        || typeof value.position !== 'number' || !Number.isFinite(value.position) || value.position < 0) {
        return null;
      }
      return { trackId: value.trackId, duration: value.duration,
        position: value.position < value.duration ? value.position : 0 };
    } catch {
      return null;
    }
  }

  hasTrack(trackId: string) {
    return this.latest?.trackId === trackId;
  }

  finish(trackId: string) {
    if (this.latest?.trackId !== trackId) return;
    this.capture(trackId, 0, this.latest.duration);
    this.flush();
  }

  capture(trackId: string, position: number, duration: number) {
    if (!this.owner || !Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
    const seconds = position >= duration ? 0 : Math.max(0, Math.floor(position));
    if (this.latest?.trackId === trackId && this.latest.position === seconds && this.latest.duration === duration) return;
    this.latest = { trackId, position: seconds, duration };
    if (this.saved?.trackId !== trackId || Date.now() - this.lastWrite >= 5000) this.flush();
  }

  flush() {
    const { owner, latest } = this;
    if (!owner || !latest || latest === this.saved) return;
    this.saved = latest;
    this.lastWrite = Date.now();
    // Web AsyncStorage writes to localStorage before returning the promise, including on pagehide.
    void AsyncStorage.setItem(keyFor(owner), JSON.stringify(latest)).catch(() => {
      if (this.owner === owner && this.saved === latest) this.saved = null;
    });
  }
}
