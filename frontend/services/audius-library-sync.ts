import type { Track } from '../constants/moodflow';
import { prepareAudiusTrack } from './audius-search-service';

/** Import only after real playback; concurrent/replayed listens share one request. */
export class AudiusLibrarySync {
  private pending = new Map<string, Promise<void>>();
  private failed = new Map<string, Track>();
  private saved = new Map<string, Track>();

  constructor(
    private readonly imported: (track: Track) => void,
    private readonly status: (error: string | null) => void,
  ) {}

  sync(track: Track): Promise<void> {
    const source = track.audiusSourceId;
    if (!source) return Promise.resolve();
    const cached = this.saved.get(source);
    if (cached) { this.imported(cached); return Promise.resolve(); }
    const running = this.pending.get(source);
    if (running) return running;
    const task = (async () => {
      try {
        const stored = await prepareAudiusTrack(track);
        if (!stored.id) throw new Error('Máy chủ chưa trả về mã bài đã lưu.');
        this.imported(stored);
        this.saved.set(source, stored);
        this.failed.delete(source);
        this.status(this.failed.size ? 'Còn bài Audius chưa lưu. Bấm Thử lưu lại.' : null);
      } catch (error) {
        this.failed.set(source, track);
        const message = error && typeof error === 'object' && 'message' in error ? String(error.message) : 'Lỗi kết nối.';
        this.status(`Nhạc vẫn phát, nhưng chưa thêm được bài vào kho: ${message}`);
      } finally {
        this.pending.delete(source);
      }
    })();
    this.pending.set(source, task);
    return task;
  }

  async retry() {
    await Promise.all([...this.failed.values()].map(track => this.sync(track)));
    await Promise.all(this.pending.values());
  }
}
