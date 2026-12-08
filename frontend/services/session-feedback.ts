import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MoodId } from '../constants/moodflow';
import { newListeningId } from './listening-history-tracker';

export interface FeedbackJourney {
  id?: string;
  title?: string;
  moodBefore: MoodId;
}

export interface FeedbackSession {
  id: string;
  userId: string;
  journey?: FeedbackJourney;
  startedAt: string;
  listenedSeconds: number;
}

const prefixFor = (userId: string) => `moodflow:session-feedback:${userId}:`;
const sessionKey = (session: FeedbackSession) => prefixFor(session.userId) + session.id;

export async function readPendingFeedback(userId: string): Promise<FeedbackSession | null> {
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefixFor(userId)));
    if (!keys.length) return null;
    const records = await AsyncStorage.multiGet(keys);
    let latest: FeedbackSession | null = null;
    for (const [key, value] of records) {
      try {
        const session: FeedbackSession | null = JSON.parse(value ?? 'null');
        if (session?.userId === userId && sessionKey(session) === key &&
          Number.isSafeInteger(session.listenedSeconds) && session.listenedSeconds > 0 &&
          Number.isFinite(Date.parse(session.startedAt)) && (!latest || session.startedAt > latest.startedAt)) {
          latest = session;
        }
      } catch { /* Even if one checkpoint is unreadable, the others can be recovered. */ }
    }
    return latest;
  } catch {
    return null;
  }
}

export function removePendingFeedback(session: FeedbackSession) {
  return AsyncStorage.removeItem(sessionKey(session));
}

export class ListeningFeedbackStore {
  private session: FeedbackSession | null = null;
  private seconds = 0;
  private saved: FeedbackSession | null = null;

  record(userId: string, seconds: number, journey?: FeedbackJourney) {
    if (seconds <= 0) return;
    const previous = this.session;
    if (!previous || previous.userId !== userId || previous.journey?.id !== journey?.id ||
      previous.journey?.title !== journey?.title || previous.journey?.moodBefore !== journey?.moodBefore) {
      this.finish();
      this.session = { id: newListeningId(), userId, journey, startedAt: new Date().toISOString(), listenedSeconds: 0 };
    }
    this.seconds += seconds;
    const listenedSeconds = Math.floor(this.seconds + 1e-6);
    if (this.session && listenedSeconds > this.session.listenedSeconds) {
      this.session = { ...this.session, listenedSeconds };
    }
    this.flush();
  }

  flush() {
    const session = this.session;
    if (!session?.listenedSeconds || this.saved === session) return;
    this.saved = session;
    void AsyncStorage.setItem(sessionKey(session), JSON.stringify(session)).catch(() => {
      if (this.saved === session) this.saved = null;
    });
  }

  finish(): FeedbackSession | null {
    this.flush();
    const session = this.session;
    this.session = null;
    this.seconds = 0;
    this.saved = null;
    return session?.listenedSeconds ? session : null;
  }
}
