import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Track } from '@/constants/moodflow';
import { PlayerService } from '@/services/player-service';
import { SynthPresetId } from '@/services/audio-presets';
import { PlaybackProgress } from '@/services/audio-engine.types';
import { ListeningContext, ListeningHistoryTracker } from '@/services/listening-history-tracker';
import { ListeningHistoryWriter } from '@/services/listening-history-service';
import { supabase } from '@/lib/supabase';
import { getBackendSession } from '@/services/backend-session';
import { bindListeningAccount } from '@/services/listening-account';
import { watchAudiusAnalysis, AudiusAnalysisStatus } from '@/services/audius-analysis-service';
import { rememberTrack, selectionKey } from '@/services/track-selection';
import { PlaybackResume, PlaybackResumeStore } from '@/services/playback-resume';
import { AppState, Platform } from 'react-native';
import { ensureGuestSession, guestSessionErrorMessage } from '@/services/guest-session';
import { FeedbackSession, ListeningFeedbackStore, readPendingFeedback } from '@/services/session-feedback';

export interface PlayerStageInfo {
  index: number;
  total: number;
  title: string;
}

export interface PlayerQueueEntry {
  track: Track;
  stageInfo: PlayerStageInfo | null;
  historyContext?: ListeningContext;
}

interface PlayerContextValue {
  localPreview: boolean;
  queue: PlayerQueueEntry[];
  currentIndex: number;
  isPlaying: boolean;
  position: number;
  duration: number;
  isBuffering: boolean;
  nowPlaying: Track | null;
  stageInfo: PlayerStageInfo | null;
  // Keep existing consumers compatible while using real playback status.
  playing: boolean;
  elapsedSeconds: number;
  durationSeconds: number;
  presetId: SynthPresetId;
  volume: number;
  error: string | null;
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => void;
  stop: () => Promise<void>;
  setPreset: (presetId: SynthPresetId) => Promise<void>;
  setVolume: (volume: number) => void;
  seekTo: (seconds: number) => void;
  playTrack: (track: Track, stageInfo?: PlayerStageInfo | null, queue?: PlayerQueueEntry[], queueIndex?: number) => void;
  enqueueTracks: (tracks: Track[]) => void;
  previousTrack: () => void;
  nextTrack: () => void;
  initializeLibrary: (tracks: Track[], playbackOwner: string | null) => (() => void) | undefined;
  historyError: string | null;
  historyEnabled: boolean;
  historyRevision: number;
  retryHistory: () => Promise<void>;
  startGuestSession: () => Promise<void>;
  guestSessionLoading: boolean;
  guestSessionError: string | null;
  feedback: FeedbackSession | null;
  finishSession: () => void;
  closeFeedback: () => void;
  analysisStatus: AudiusAnalysisStatus | null;
  catalogRevision: number;
  recentTrackIds: string[];
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children, localPreview = false }: { children: ReactNode; localPreview?: boolean }) {
  const [writer] = useState(() => new ListeningHistoryWriter());
  const [feedbackStore] = useState(() => new ListeningFeedbackStore());
  const feedbackOwner = useRef<string | null>(null);
  const [service] = useState(() => new PlayerService(localPreview
    ? undefined : new ListeningHistoryTracker((record) => writer.enqueue(record), undefined, undefined,
      (seconds, journey) => {
        const userId = feedbackOwner.current;
        if (userId) feedbackStore.record(userId, seconds, journey);
      })));
  const [resumeStore] = useState(() => new PlaybackResumeStore());
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [recentTrackIds, setRecentTrackIds] = useState<string[]>([]);
  const [historyEnabled, setHistoryEnabled] = useState(false);
  const [historyRevision, setHistoryRevision] = useState(0);
  const [guestSessionLoading, setGuestSessionLoading] = useState(false);
  const [guestSessionError, setGuestSessionError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackSession | null>(null);
  const [analysisSourceId, setAnalysisSourceId] = useState<string | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState<AudiusAnalysisStatus | null>(null);
  const [queue, setQueue] = useState<PlayerQueueEntry[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [status, setStatus] = useState<PlaybackProgress>({ position: 0, duration: 0, isPlaying: false, isBuffering: false });
  const [presetId, setPresetId] = useState<SynthPresetId>('deep-work');
  const [volume, setVolumeState] = useState(0.55);
  const [error, setError] = useState<string | null>(null);
  const queueRef = useRef(queue);
  const initialLibraryQueue = useRef(false);
  const indexRef = useRef(0);
  const wantsPlay = useRef(false);
  const request = useRef(0);
  const idleRequest = useRef(0);
  const restored = useRef<PlaybackResume | null>(null);
  const pendingLoad = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);
  const wasPlaying = useRef(false);

  const promptForFeedback = useCallback(() => {
    const session = feedbackStore.finish();
    if (session) setFeedback(session);
  }, [feedbackStore]);
  const closeFeedback = useCallback(() => setFeedback(null), []);

  const reportError = useCallback((reason: unknown) => {
    if (reason instanceof Error && reason.name === 'AbortError') return;
    wantsPlay.current = false;
    service.pause();
    if (mounted.current) setError(reason instanceof Error ? reason.message : 'Không thể phát bài hát.');
  }, [service]);

  const loadEntry = useCallback(async (index: number, autoPlay: boolean) => {
    const backendUser = !localPreview && getBackendSession()?.userId;
    if (backendUser) { service.setHistoryUser(backendUser); setHistoryEnabled(true); }
    const entry = queueRef.current[index];
    if (!entry) return;
    resumeStore.flush();
    const resume = restored.current?.trackId === entry.track.id ? restored.current : null;
    restored.current = resume;
    const version = ++request.current;
    indexRef.current = index;
    wantsPlay.current = autoPlay;
    setCurrentIndex(index);
    setError(null);
    setAnalysisSourceId(null);
    setAnalysisStatus(null);
    // Preview playback can use a public stream without importing it into the catalog.
    const track = localPreview ? { ...entry.track, audiusSourceId: undefined } : entry.track;
    const loading = service.load(track, entry.historyContext, resume?.position);
    pendingLoad.current = loading;
    try {
      await loading;
      if (version !== request.current || !mounted.current) return;
      restored.current = null;
      setAnalysisSourceId(!localPreview && entry.track.id ? entry.track.audiusSourceId ?? null : null);
      if (wantsPlay.current) {
        await service.play();
        if (version === request.current && !wantsPlay.current) service.pause();
      }
    } catch (reason) {
      if (version === request.current) reportError(reason);
    } finally {
      if (pendingLoad.current === loading) pendingLoad.current = null;
    }
  }, [localPreview, reportError, resumeStore, service]);

  useEffect(() => {
    if (!analysisSourceId) return;
    return watchAudiusAnalysis(analysisSourceId, (analysis) => {
      setAnalysisStatus(analysis);
      if (analysis.state !== 'ready' || !analysis.features) return;
      // Database features changed: refresh any open Music DNA view, even after the listen ended.
      setHistoryRevision(version => version + 1);
      setCatalogRevision(version => version + 1);
      const energy = analysis.features.energy;
      if (Number.isFinite(energy)) {
        const entries = queueRef.current.map(entry => entry.track.audiusSourceId === analysisSourceId
          ? { ...entry, track: { ...entry.track, energy } } : entry);
        queueRef.current = entries;
        setQueue(entries);
      }
    });
  }, [analysisSourceId]);

  useEffect(() => {
    mounted.current = true;
    const offHistory = writer.onStatus((message) => {
      setHistoryError(message);
      if (message === null) setHistoryRevision((version) => version + 1);
    });
    const offImportStatus = service.onImportStatus(setImportError);
    const offImported = service.onImported((track) => {
      if (queueRef.current[indexRef.current]?.track.audiusSourceId === track.audiusSourceId) setAnalysisSourceId(track.audiusSourceId ?? null);
      const entries = queueRef.current.map(entry => entry.track.audiusSourceId === track.audiusSourceId
        ? { ...entry, track: { ...entry.track, ...track } } : entry);
      queueRef.current = entries;
      setQueue(entries);
      setCatalogRevision(version => version + 1);
    });
    const offAccount = localPreview ? undefined : bindListeningAccount(supabase.auth, (userId) => {
      service.setHistoryUser(userId);
      setHistoryEnabled(Boolean(userId));
      if (userId) setGuestSessionError(null);
    }, () => writer.flush());
    const checkpoint = () => {
      service.captureHistory();
      feedbackStore.flush();
      resumeStore.flush();
    };
    const appStateListener = AppState.addEventListener('change', (next) => {
      if (!localPreview && next === 'active') void writer.flush();
      if (next !== 'active') checkpoint();
    });
    const onVisibilityChange = () => { if (document.hidden) checkpoint(); };
    const hasPageEvents = Platform.OS === 'web' && typeof window !== 'undefined';
    if (hasPageEvents) {
      window.addEventListener('pagehide', checkpoint);
      document.addEventListener('visibilitychange', onVisibilityChange);
    }
    const offProgress = service.onProgress((progress) => {
      const track = queueRef.current[indexRef.current]?.track;
      if (track?.id && !progress.isBuffering && (progress.isPlaying
        || (!pendingLoad.current && resumeStore.hasTrack(track.id)))) {
        resumeStore.capture(track.id, progress.position, progress.duration);
      }
      if (progress.isPlaying && !progress.isBuffering) {
        if (track) setRecentTrackIds(recent => recent[0] === selectionKey(track)
          ? recent : rememberTrack(recent, track));
      }
      if (wasPlaying.current && !progress.isPlaying && !progress.isBuffering) {
        wantsPlay.current = false;
        resumeStore.flush();
      }
      wasPlaying.current = progress.isPlaying;
      setStatus(progress);
    });
    const offError = service.onError(reportError);
    const offEnd = service.onEnd(() => {
      const ended = queueRef.current[indexRef.current]?.track.id;
      if (ended) resumeStore.finish(ended);
      const next = indexRef.current + 1;
      if (next < queueRef.current.length) void loadEntry(next, true);
      else {
        wantsPlay.current = false;
        service.pause();
        promptForFeedback();
      }
    });
    return () => {
      checkpoint();
      if (hasPageEvents) {
        window.removeEventListener('pagehide', checkpoint);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      mounted.current = false;
      // Invalidate outstanding async playback operations; this ref is a version counter.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++request.current;
      wantsPlay.current = false;
      pendingLoad.current = null;
      offProgress(); offError(); offEnd();
      offHistory();
      offImported(); offImportStatus();
      offAccount?.();
      appStateListener.remove();
      service.dispose();
      feedbackStore.finish();
    };
  }, [feedbackStore, loadEntry, localPreview, promptForFeedback, reportError, resumeStore, service, writer]);

  const play = useCallback(async () => {
    const backendUser = !localPreview && getBackendSession()?.userId;
    if (backendUser) { service.setHistoryUser(backendUser); setHistoryEnabled(true); }
    wantsPlay.current = true;
    setError(null);
    if (!service.hasTrack && !pendingLoad.current) {
      await loadEntry(indexRef.current, true);
      return;
    }
    const version = request.current;
    try {
      if (pendingLoad.current) {
        // The load operation already resumes according to wantsPlay when it finishes.
        await pendingLoad.current;
        return;
      }
      if (!wantsPlay.current || version !== request.current || !mounted.current) return;
      if (status.duration > 0 && status.position >= status.duration) await service.seek(0);
      await service.play();
      if (version === request.current && !wantsPlay.current) service.pause();
    } catch (reason) {
      if (version === request.current) reportError(reason);
    }
  }, [loadEntry, localPreview, reportError, service, status.duration, status.position]);

  const pause = useCallback(() => {
    wantsPlay.current = false;
    service.pause();
    resumeStore.flush();
  }, [resumeStore, service]);

  const togglePlay = useCallback(() => {
    if (wantsPlay.current || status.isPlaying) pause();
    else void play();
  }, [pause, play, status.isPlaying]);

  const stop = useCallback(async () => {
    resumeStore.flush();
    ++request.current;
    wantsPlay.current = false;
    pendingLoad.current = null;
    restored.current = null;
    service.stop();
    setError(null);
    if (!localPreview) {
      await service.retryImports();
      await writer.flush();
    }
  }, [localPreview, resumeStore, service, writer]);

  const finishSession = useCallback(() => {
    void stop();
    promptForFeedback();
  }, [promptForFeedback, stop]);

  const retryHistory = useCallback(async () => {
    if (!localPreview) {
      await service.retryImports();
      await writer.flush();
    }
  }, [localPreview, service, writer]);

  const startGuestSession = useCallback(async () => {
    if (localPreview) return;
    setGuestSessionLoading(true);
    setGuestSessionError(null);
    try {
      const session = await ensureGuestSession();
      if (!mounted.current) return;
      service.setHistoryUser(getBackendSession()?.userId ?? session.user.id);
      setHistoryEnabled(true);
      await writer.flush();
    } catch (reason) {
      if (mounted.current) setGuestSessionError(guestSessionErrorMessage(reason));
    } finally {
      if (mounted.current) setGuestSessionLoading(false);
    }
  }, [localPreview, service, writer]);

  const setPreset = useCallback(async (preset: SynthPresetId) => {
    setPresetId(preset);
    try { await service.setPreset(preset); }
    catch (reason) { if (!(reason instanceof Error && reason.name === 'AbortError')) reportError(reason); }
  }, [reportError, service]);

  const setVolume = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    const bounded = Math.max(0, Math.min(1, value));
    setVolumeState(bounded);
    service.setVolume(bounded);
  }, [service]);

  const seekTo = useCallback((seconds: number) => {
    const resume = restored.current;
    if (resume && !pendingLoad.current && !service.hasTrack && Number.isFinite(seconds)) {
      const position = Math.max(0, Math.min(seconds, Math.ceil(resume.duration) - 1));
      restored.current = { ...resume, position };
      setStatus(current => ({ ...current, position }));
      resumeStore.capture(resume.trackId, position, resume.duration);
      resumeStore.flush();
      return;
    }
    const version = request.current;
    void service.seek(seconds).catch((reason) => {
      if (version === request.current) reportError(reason);
    });
  }, [reportError, resumeStore, service]);

  const nextTrack = useCallback(() => {
    if (queueRef.current.length) void loadEntry((indexRef.current + 1) % queueRef.current.length, wantsPlay.current);
  }, [loadEntry]);

  const previousTrack = useCallback(() => {
    if (status.position > 3) { seekTo(0); return; }
    const length = queueRef.current.length;
    if (length) void loadEntry((indexRef.current - 1 + length) % length, wantsPlay.current);
  }, [loadEntry, seekTo, status.position]);

  const playTrack = useCallback((track: Track, stageInfo: PlayerStageInfo | null = null, entries?: PlayerQueueEntry[], index = 0) => {
    const nextQueue = entries?.length ? entries : [{ track, stageInfo }];
    initialLibraryQueue.current = false;
    queueRef.current = nextQueue;
    setQueue(nextQueue);
    void loadEntry(Math.max(0, Math.min(nextQueue.length - 1, index)), true);
  }, [loadEntry]);

  const enqueueTracks = useCallback((tracks: Track[]) => {
    const existing = initialLibraryQueue.current ? queueRef.current.slice(0, indexRef.current + 1) : queueRef.current;
    const keys = new Set(existing.slice(indexRef.current).map(entry => selectionKey(entry.track)));
    const additions = tracks.flatMap(track => {
      const key = selectionKey(track);
      if (keys.has(key)) return [];
      keys.add(key);
      return [{ track, stageInfo: null }];
    });
    if (!additions.length) return;
    initialLibraryQueue.current = false;
    queueRef.current = [...existing, ...additions];
    setQueue(queueRef.current);
  }, []);

  const initializeLibrary = useCallback((tracks: Track[], playbackOwner: string | null) => {
    if (resumeStore.setOwner(playbackOwner)) {
      idleRequest.current = ++request.current;
      wantsPlay.current = false;
      pendingLoad.current = null;
      restored.current = null;
      queueRef.current = [];
      initialLibraryQueue.current = false;
      indexRef.current = 0;
      service.stop();
      feedbackStore.finish();
      const userId = playbackOwner?.startsWith('account:') ? playbackOwner.slice('account:'.length) : null;
      feedbackOwner.current = userId;
      setFeedback(null);
      if (userId) {
        const ownerVersion = idleRequest.current;
        void readPendingFeedback(userId).then((session) => {
          if (mounted.current && ownerVersion === idleRequest.current && session) {
            setFeedback(current => current ?? session);
          }
        });
      }
      setQueue([]);
      setCurrentIndex(0);
      setRecentTrackIds([]);
      setError(null);
      setAnalysisSourceId(null);
      setAnalysisStatus(null);
    }
    if (!playbackOwner || !tracks.length || request.current !== idleRequest.current) return;
    let active = true;
    const version = request.current;
    void resumeStore.read().then((resume) => {
      if (!active || request.current !== version) return;
      const index = resume ? tracks.findIndex(track => track.id === resume.trackId) : -1;
      restored.current = index >= 0 ? resume : null;
      if (restored.current) {
        const { position, duration } = restored.current;
        setStatus({ position, duration, isPlaying: false, isBuffering: false });
      }
      const entries = tracks.map((track) => ({ track, stageInfo: { index: 0, total: 1, title: 'Thư viện' } }));
      queueRef.current = entries;
      initialLibraryQueue.current = true;
      indexRef.current = Math.max(0, index);
      setQueue(entries);
      setCurrentIndex(indexRef.current);
    });
    return () => { active = false; };
  }, [feedbackStore, resumeStore, service]);

  const value = useMemo<PlayerContextValue>(() => ({
    localPreview, queue, currentIndex, ...status,
    nowPlaying: queue[currentIndex]?.track ?? null,
    stageInfo: queue[currentIndex]?.stageInfo ?? null,
    playing: status.isPlaying,
    elapsedSeconds: status.position,
    durationSeconds: status.duration,
    presetId, volume, error, play, pause, togglePlay, stop,
    historyError: historyError || importError, historyEnabled, historyRevision, retryHistory,
    catalogRevision, recentTrackIds,
    startGuestSession, guestSessionLoading, guestSessionError,
    feedback, finishSession, closeFeedback, analysisStatus,
    setPreset, setVolume, seekTo, playTrack, enqueueTracks, previousTrack, nextTrack, initializeLibrary,
  }), [localPreview, queue, currentIndex, status, presetId, volume, error, play, pause, togglePlay, stop, setPreset, setVolume, seekTo, playTrack, enqueueTracks, previousTrack, nextTrack, initializeLibrary, historyError, importError, catalogRevision, recentTrackIds, historyEnabled, historyRevision, retryHistory, startGuestSession, guestSessionLoading, guestSessionError, feedback, finishSession, closeFeedback, analysisStatus]);

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('usePlayer must be used within a PlayerProvider.');
  return context;
}
