import { COLORS, isDurationMinutes, moodById, Track, TRACK_POOL, JourneySelection, NAV_ITEMS } from "@/constants/moodflow";
import { PlayerQueueEntry, usePlayer } from "@/contexts/PlayerContext";
import { supabase } from "@/lib/supabase";
import { AIParsedResult } from "@/services/ai-prompt-parser";
import { presetForMoodActivity } from "@/services/audio-presets";
import { generateJourney, Journey, Stage } from "@/services/journey-generator";
import { playScan } from '@/services/scan-audio';
import { normalizeSavedJourney } from "@/services/journey-library";
import { loadMusicCatalog } from "@/services/track-catalog";
import { trackKey } from "@/services/track-source";
import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  ActivityIndicator,
  AppState,
  View,
} from "react-native";
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Shared Layout Components
import BottomPlayer from "@/components/moodflow/player/BottomPlayer";
import AmbientGlow from "@/components/moodflow/shared/AmbientGlow";
import Icon from "@/components/moodflow/shared/Icon";
import MobileNav from "@/components/moodflow/shared/MobileNav";
import Sidebar from "@/components/moodflow/shared/Sidebar";

// Feature Pages
import CommunityPage from "@/components/moodflow/community/CommunityPage";
import DiscoverPage from "@/components/moodflow/discover/DiscoverPage";
import HomePage from "@/components/moodflow/home/HomePage";
import JourneyPage from "@/components/moodflow/journey/JourneyPage";
import MusicDNAPage from "@/components/moodflow/music-dna/MusicDNAPage";
import MyMusicPage from "@/components/moodflow/my-music/MyMusicPage";
import SettingsPage from "@/components/moodflow/settings/SettingsPage";
import StatisticsPage from "@/components/moodflow/statistics/StatisticsPage";


import AIAssistantModal from "@/components/moodflow/ai-assistant/AIAssistantModal";
import GeneratingModal from "@/components/moodflow/ai-assistant/GeneratingModal";
import NowPlayingModal from "@/components/moodflow/player/NowPlayingModal";
import SessionFeedbackModal from "@/components/moodflow/statistics/SessionFeedbackModal";

// Auth Screen
import AuthScreen from '@/app/auth';
import type { DNARecommendationPreferences } from "@/services/dna-service";
import {
  DEFAULT_DNA_PREFERENCES,
  getDNARecommendationPreferences,
} from "@/services/dna-service";
import { ApiError, CurrentUser, cacheUser, clearSession } from '@/services/api-client';
import { DEFAULT_JOURNEY_DEFAULTS, getCurrentUser, getSettings } from '@/services/settings-service';
import { getJourneyTracks, saveJourney } from '@/services/journey-service';
import { askHybridAssistant, type HybridIntent, type HybridJourneyDraft } from '@/services/hybrid-ai';
import { timeJourneyStages, toHybridJourney } from '@/services/hybrid-journey';

const previewNavItems = NAV_ITEMS.filter(({ id }) => ['home', 'discover', 'journey'].includes(id));

export default function MoodFlowMain() {
  const {
    localPreview,
    playTrack: selectTrack,
    enqueueTracks,
    pause: pausePlayback,
    togglePlay,
    stop: stopPlayback,
    setPreset,
    playing,
    nowPlaying,
    stageInfo,
    elapsedSeconds,
    durationSeconds,
    seekTo,
    initializeLibrary,
    nextTrack,
    previousTrack,
    queue,
    currentIndex,
    queueEndCount,
    catalogRevision,
    recentTrackIds,
  } = usePlayer();
  const [dnaPreferences, setDnaPreferences] =
    useState<DNARecommendationPreferences>(DEFAULT_DNA_PREFERENCES);
  const [dnaPreferencesReady, setDnaPreferencesReady] = useState(false);
  const [dnaPreferencesLoadError, setDnaPreferencesLoadError] = useState<
    string | null
  >(null);

  const [authed, setAuthed] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [sessionChecking, setSessionChecking] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const sessionVersion = React.useRef(0);
  const sessionRequest = React.useRef<AbortController | null>(null);
  const logoutInFlight = React.useRef(false);
  const userName = user?.displayName || 'Người nghe';
  const userId = user?.id || 'guest';
  const userRole = user?.role || 'user';
  const playbackOwner = localPreview ? 'preview' : authed && user ? `account:${user.id}` : null;

  const refreshSession = React.useCallback(async () => {
    const version = ++sessionVersion.current;
    sessionRequest.current?.abort();
    const controller = new AbortController();
    sessionRequest.current = controller;
    setSessionChecking(true);
    setSessionError(null);
    try {
      const current = await getCurrentUser(controller.signal);
      if (controller.signal.aborted || version !== sessionVersion.current) return;
      setUser(current);
      setAuthed(true);
      void cacheUser(current).catch(() => {});
    } catch (error) {
      if (controller.signal.aborted || version !== sessionVersion.current) return;
      setUser(null);
      setAuthed(false);
      if (!(error instanceof ApiError && error.status === 401)) {
        setSessionError(error instanceof Error ? error.message : 'Không xác minh được phiên đăng nhập.');
      }
    } finally {
      if (!controller.signal.aborted && version === sessionVersion.current) setSessionChecking(false);
    }
  }, []);

  React.useEffect(() => {
    if (localPreview) return;
    void refreshSession();
    return () => {
      sessionVersion.current += 1;
      sessionRequest.current?.abort();
    };
  }, [localPreview, refreshSession]);

  React.useEffect(() => {
    let active = true;
    setDnaPreferencesReady(false);
    setDnaPreferencesLoadError(null);
    setDnaPreferences(DEFAULT_DNA_PREFERENCES);

    getDNARecommendationPreferences(userId)
      .then((preferences) => {
        if (active) setDnaPreferences(preferences);
      })
      .catch((cause: unknown) => {
        if (active) {
          setDnaPreferencesLoadError(
            cause instanceof Error
              ? cause.message
              : "Không thể tải tùy chỉnh Music DNA.",
          );
        }
      })
      .finally(() => {
        if (active) setDnaPreferencesReady(true);
      });

    return () => {
      active = false;
    };
  }, [userId]);


  // App Navigation & Responsive
  const [page, setPage] = useState("home");
  const mainScroll = useRef<ScrollView>(null);
  const [collapsed, setCollapsed] = useState(false);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;
  const { bottom: bottomInset } = useSafeAreaInsets();

  useEffect(() => {
    mainScroll.current?.scrollTo({ y: 0, animated: false });
  }, [page]);

  // Modals & Assistant
  const [aiOpen, setAiOpen] = useState(false);
  const [aiReady, setAiReady] = useState(false);
  const [nowPlayingModal, setNowPlayingModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [assistantScan, setAssistantScan] = useState(false);
  const [hybridDraftContext, setHybridDraftContext] = useState<string | null>(null);
  const [generationStep, setGenerationStep] = useState(0);
  const generationVersion = React.useRef(0);
  const generationInterval = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const generationTimeout = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const generationRequest = React.useRef<AbortController | null>(null);
  const generationScan = React.useRef<ReturnType<typeof playScan> | null>(null);

  const cancelGeneration = React.useCallback(() => {
    generationVersion.current += 1;
    if (generationInterval.current) clearInterval(generationInterval.current);
    if (generationTimeout.current) clearTimeout(generationTimeout.current);
    generationRequest.current?.abort();
    generationScan.current?.();
    generationScan.current = null;
  }, []);

  React.useEffect(() => () => cancelGeneration(), [cancelGeneration]);
  React.useEffect(() => {
    if (!assistantScan || !isGenerating) return;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'background') {
        cancelGeneration();
        setIsGenerating(false);
      }
    });
    return () => subscription.remove();
  }, [assistantScan, cancelGeneration, isGenerating]);

  React.useEffect(() => {
    setAiReady(true);
  }, []);

  // App State: Mood selection & generated journey
  const [state, setState] = useState<JourneySelection>({ ...DEFAULT_JOURNEY_DEFAULTS });
  const [defaults, setDefaults] = useState<JourneySelection | null>(null);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);
  const [defaultsRetry, setDefaultsRetry] = useState(0);
  const defaultsRequest = React.useRef<AbortController | null>(null);
  const selectionEdited = React.useRef(false);
  const renderedSession = sessionVersion.current;

  const updateSelection: React.Dispatch<React.SetStateAction<JourneySelection>> = (value) => {
    selectionEdited.current = true;
    setState(value);
  };

  React.useEffect(() => {
    setDefaults(null);
    setDefaultsError(null);
    if (!authed || userId === 'guest') return;
    const controller = new AbortController();
    defaultsRequest.current = controller;
    getSettings(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setDefaults(result.journeyDefaults);
      if (!selectionEdited.current) setState(result.journeyDefaults);
    }).catch((error) => {
      if (!controller.signal.aborted) setDefaultsError(error instanceof Error ? error.message : 'Không tải được gu mặc định.');
    });
    return () => controller.abort();
  }, [authed, userId, defaultsRetry]);

  const [journey, setJourney] = useState<Journey | null>(() =>
    generateJourney({
      moodFrom: moodById("deep_focus"),
      moodTo: moodById("calm_unwind"),
      activity: "deep_work",
      duration: 30,
    }),
  );

  const [trackPool, setTrackPool] = useState<Record<string, Track[]>>(TRACK_POOL);
  const [libraryTracks, setLibraryTracks] = useState<Track[]>([]);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadMusicCatalog()
      .then((catalog) => {
        if (!active) return;
        setTrackPool(catalog.pools);
        setLibraryTracks(catalog.tracks);
        setCatalogError(null);
      })
      .catch((reason: unknown) => {
        if (active) {
          setCatalogError(
            reason instanceof Error
              ? reason.message
              : "Không tải được thư viện nhạc.",
          );
        }
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });

    return () => {
      active = false;
    };
  }, [catalogRevision]);

  useEffect(() => initializeLibrary(libraryTracks, playbackOwner),
    [initializeLibrary, libraryTracks, playbackOwner]);

  const currentMood = moodById(state.moodFrom);

  const previousQueueEnd = useRef(queueEndCount);
  useEffect(() => {
    if (
      !localPreview && queueEndCount !== previousQueueEnd.current &&
      queue[currentIndex]?.historyContext?.stage
    )
      setFeedbackModalOpen(true);
    previousQueueEnd.current = queueEndCount;
  }, [localPreview, queueEndCount, queue, currentIndex]);

  useEffect(() => {
    if (typeof window === "undefined" || !playing) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [playing]);

  useEffect(() => {
    const nextPreset = presetForMoodActivity(state.moodTo, state.activity);
    void setPreset(nextPreset);
  }, [state.moodTo, state.activity, setPreset]);

  const playJourney = (selected: Journey) => {
    const entries: PlayerQueueEntry[] = selected.stages.flatMap((stage, index) =>
      stage.tracks.map((track) => ({
        track,
        stageInfo: { index, total: selected.stages.length, title: stage.title },
        historyContext: {
          journeyId: selected.id ?? null,
          moodId: index === 0 ? selected.moodFrom.id : selected.moodTo.id,
          activityId: selected.activityId ?? null,
          stage: stage.key,
        },
      })),
    );
    if (entries[0]) selectTrack(entries[0].track, entries[0].stageInfo, entries, 0);
  };

  // Trigger Journey Generation with 5-step animation
  const triggerGenerateJourney = (customState?: typeof state, assistantMusic?: AIParsedResult['music']) => {
    cancelGeneration();
    setHybridDraftContext(null);
    const version = generationVersion.current;
    const controller = new AbortController();
    generationRequest.current = controller;
    const activeState = customState || state;
    setAssistantScan(assistantMusic !== undefined);
    if (assistantMusic) {
      if (playing) pausePlayback();
      try { generationScan.current = playScan(); } catch { /* The visual scan can complete on its own. */ }
    }
    setIsGenerating(true);
    setGenerationStep(0);
    let step = 0;

    generationInterval.current = setInterval(() => {
      step += 1;
      setGenerationStep(step);
      if (step < 4) return;
      clearInterval(generationInterval.current!);
      generationTimeout.current = setTimeout(async () => {
        let tracks: Track[] | undefined;
        let catalogError: string | undefined;
        try {
          tracks = libraryTracks.length ? libraryTracks : await getJourneyTracks(controller.signal);
        } catch (error) {
          catalogError = error instanceof Error ? error.message : 'Không tải được catalog DB.';
        }
        if (version !== generationVersion.current) return;
        generationScan.current?.();
        generationScan.current = null;
        if (assistantMusic && tracks) {
          const libraryById = new Map(libraryTracks.map(track => [track.id, track]));
          tracks = tracks.map(track => libraryById.get(track.id) ?? track);
        }
        const j = generateJourney({
          moodFrom: moodById(activeState.moodFrom),
          moodTo: moodById(activeState.moodTo),
          activity: activeState.activity, duration: activeState.duration, tracks, trackPool,
          preferences: dnaPreferences, recentTrackIds, assistantMusic,
        });
        if (!localPreview) {
          j.saveStatus = catalogError ? 'error' : 'saving';
          j.saveError = catalogError ? `Chưa lưu DB: ${catalogError}` : undefined;
        }
        setJourney(j);
        setIsGenerating(false);
        setPage('journey');
        if (localPreview) {
          playJourney(j);
          return;
        }
        let activeJourney = j;
        if (!catalogError) {
          try {
            const saved = await saveJourney(j, controller.signal);
            if (version === generationVersion.current) {
              activeJourney = { ...saved, stages: j.stages };
              setJourney((current) => current === j ? activeJourney : current);
            }
          } catch (error) {
            if (version === generationVersion.current) {
              setJourney((current) => current === j
                ? { ...j, saveStatus: 'error', saveError: error instanceof Error ? error.message : 'Chưa lưu được hành trình.' }
                : current);
            }
          }
        }
        if (version === generationVersion.current) playJourney(activeJourney);
      }, assistantMusic ? 950 : 500);
    }, 600);
  };


  const handlePlayTrack = useCallback(
    (track: Track, stage?: Stage, stageIndex?: number) => {
      const queue: PlayerQueueEntry[] =
        stage && stageIndex !== undefined && journey
          ? journey.stages.flatMap((journeyStage, index) =>
              journeyStage.tracks.map((journeyTrack) => ({
                track: journeyTrack,
                stageInfo: {
                  index,
                  total: journey.stages.length,
                  title: journeyStage.title,
                },
                historyContext: {
                  journeyId: journey.id ?? null,
                  moodId: index === 0 ? journey.moodFrom.id : journey.moodTo.id,
                  activityId: journey.activityId ?? null,
                  stage: journeyStage.key,
                },
              })),
            )
          : libraryTracks.map((libraryTrack) => ({
              track: libraryTrack,
              stageInfo: { index: 0, total: 1, title: "Thư viện" },
            }));
      let trackIndex = queue.findIndex(
        (entry) =>
          trackKey(entry.track) === trackKey(track) &&
          (stageIndex === undefined || entry.stageInfo?.index === stageIndex),
      );
      if (trackIndex < 0) {
        queue.unshift({ track, stageInfo: null });
        trackIndex = 0;
      }
      const selectedStage =
        stage && stageIndex !== undefined && journey
          ? {
              index: stageIndex,
              total: journey.stages.length,
              title: stage.title,
            }
          : queue[trackIndex]?.stageInfo;
      selectTrack(track, selectedStage, queue, trackIndex);
    },
    [journey, selectTrack, libraryTracks],
  );

  const handleSelectJourney = (raw: Journey) => {
    setHybridDraftContext(null);
    const selected = normalizeSavedJourney(raw, libraryTracks);
    setJourney(selected);
    setState((current) => ({
      ...current, moodFrom: selected.moodFrom.id, moodTo: selected.moodTo.id,
    }));
    setPage('journey');
    playJourney(selected);
  };

  const handleNextTrack = () => {
    if (
      queue[currentIndex]?.historyContext?.stage &&
      currentIndex === queue.length - 1
    ) {
      void stopPlayback();
      if (!localPreview) setFeedbackModalOpen(true);
    } else nextTrack();
  };

  const handleTogglePlay = () => {
    togglePlay();
  };

  const applyFromAI = (parsed: AIParsedResult) => {
    if (!isDurationMinutes(parsed.duration)) return;
    const next = {
      moodFrom: parsed.mood,
      moodTo: parsed.goal,
      activity: parsed.activity,
      duration: parsed.duration,
    };
    updateSelection(next);
    triggerGenerateJourney(next, parsed.music);
  };

  const playAssistantTracks = (tracks: Track[]) => {
    if (!tracks.length) return;
    selectTrack(tracks[0], null, tracks.map(track => ({track,stageInfo:null})), 0);
  };

  const createHybridJourney = (_tracks: Track[], intent: HybridIntent, _saveOnly?: boolean,
    draft?: HybridJourneyDraft, conversationId?: string) => {
    if (!draft) throw new Error('Chưa đủ bài để tạo bốn chặng. Hãy chọn thêm bài hoặc mở rộng tìm kiếm.');
    const next = toHybridJourney(draft,intent);
    cancelGeneration();
    setHybridDraftContext(null);
    const version = generationVersion.current;
    if (playing) pausePlayback();
    try { generationScan.current = playScan(); } catch { /* Allow the visual scan without audio output. */ }
    setAssistantScan(true);
    setIsGenerating(true);
    setGenerationStep(0);
    let step = 0;
    generationInterval.current = setInterval(() => setGenerationStep(Math.min(4, ++step)),600);
    generationTimeout.current = setTimeout(() => {
      if (version !== generationVersion.current) return;
      cancelGeneration();
      setJourney(next);
      setHybridDraftContext(conversationId ?? null);
      setIsGenerating(false);
      setPage('journey');
    },3350);
  };

  const replaceHybridTrack = async (stageIndex: number, trackIndex: number) => {
    if (!hybridDraftContext || !journey || journey.id) return;
    const source = journey;
    const response = await askHybridAssistant({message:'Đổi bài khác',action:'replace',conversationId:hybridDraftContext});
    if (renderedSession !== sessionVersion.current || logoutInFlight.current) return;
    const ids = new Set(source.stages.flatMap(stage=>stage.tracks.map(track=>track.id)));
    const replacement = response.tracks.find(track=>!ids.has(track.id));
    if (!replacement) throw new Error('Kho chưa có thêm bài phù hợp để đổi.');
    const stages = timeJourneyStages(source.stages.map((stage,index) => index === stageIndex
      ? {...stage,tracks:stage.tracks.map((track,position)=>position===trackIndex ? replacement : track)} : stage));
    setJourney(current=>current === source ? {...current,stages,actualSeconds:Math.round((stages.at(-1)?.endMin ?? 0)*60)} : current);
  };

  // Switch page content
  const renderPage = () => {
    if (localPreview && !previewNavItems.some(({ id }) => id === page)) return null;
    switch (page) {
      case "home":
        return (
          <HomePage
            state={state}
            setState={updateSelection}
            onCreateJourney={() => triggerGenerateJourney()}
            onOpenAI={() => setAiOpen(true)}
            aiReady={aiReady}
            userName={userName}
            defaultsReady={!!defaults}
            defaultsError={defaultsError}
            onApplyDefaults={() => { if (defaults) updateSelection({ ...defaults }); }}
            onRetryDefaults={() => setDefaultsRetry((value) => value + 1)}
          />
        );
      case "journey":
        return (
          <JourneyPage
            journey={journey}
            readOnly={localPreview}
            onPlayTrack={handlePlayTrack}
            onReplaceTrack={hybridDraftContext && !journey?.id ? replaceHybridTrack : undefined}
            onJourneyChange={(next) => {
              if (renderedSession !== sessionVersion.current || logoutInFlight.current) return;
              setJourney(next);
            }}
          />
        );
      case "dna":
        return (
          <MusicDNAPage
            userId={userId}
            preferences={dnaPreferences}
            preferencesReady={dnaPreferencesReady}
            preferencesLoadError={dnaPreferencesLoadError}
            onPreferencesChange={setDnaPreferences}
          />
        );
      case 'discover':
        return (
          <DiscoverPage
            preferredMoodId={state.moodFrom}
            preferredActivityId={state.activity}
            onSelectJourney={handleSelectJourney}
            libraryTracks={libraryTracks}
            onPlayTrack={handlePlayTrack}
          />
        );
      case 'mymusic':
        return (
          <MyMusicPage
            onPlayTrack={handlePlayTrack}
            onSelectJourney={handleSelectJourney}
            onGoToHome={() => setPage("home")}
          />
        );
      case "community":
        return (
          <CommunityPage
            onSelectJourney={handleSelectJourney}
            userId={userId}
            userName={userName}
            userRole={userRole}
          />
        );
      case "stats":
        return (
          <StatisticsPage
            userId={userId}
            userName={userName}
            currentJourney={journey}
          />
        );
      case 'settings':
        if (!user) return null;
        return (
          <SettingsPage
            key={user.id}
            user={user}
            onUserChanged={(next) => {
              if (renderedSession !== sessionVersion.current || logoutInFlight.current || next.id !== user.id) return;
              setUser(next);
              void cacheUser(next).catch(() => {});
            }}
            onDefaultsChanged={(value) => {
              if (renderedSession !== sessionVersion.current || logoutInFlight.current) return;
              defaultsRequest.current?.abort();
              setDefaults(value);
              setDefaultsError(null);
            }}
            onLogout={handleLogout}
          />
        );
      default:
        return null;
    }
  };

  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  const performActualLogout = async () => {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    sessionVersion.current += 1;
    sessionRequest.current?.abort();
    defaultsRequest.current?.abort();
    cancelGeneration();
    setIsGenerating(false);
    try {
      await stopPlayback();
      await clearSession();
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
      setUser(null);
      setAuthed(false);
      setSessionChecking(false);
      setSessionError(null);
      setDefaults(null);
      setDefaultsError(null);
      selectionEdited.current = false;
      setState({ ...DEFAULT_JOURNEY_DEFAULTS });
      setJourney(null);
      setPage('home');
      setAiOpen(false);
      setNowPlayingModal(false);
      setFeedbackModalOpen(false);
    } catch {
      setSessionError('Chưa xóa được toàn bộ phiên. Vui lòng thử đăng xuất lại.');
    } finally {
      setLogoutPending(false);
      logoutInFlight.current = false;
    }
  };

  const handleLogout = () => {
    // Khi người dùng bấm đăng xuất hoặc tắt app: Bật Pop-up đánh giá cảm xúc & lưu CSDL
    setLogoutPending(true);
    setFeedbackModalOpen(true);
  };

  // If user is not logged in, render AuthScreen
  if (!localPreview && (sessionChecking || sessionError)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg, padding: 24, gap: 16 }}>
        {sessionChecking ? <ActivityIndicator color="#22D3EE" /> : (
          <>
            <Text style={{ color: COLORS.danger }}>{sessionError}</Text>
            <Pressable accessibilityRole="button" onPress={() => { if (authed) void performActualLogout(); else void refreshSession(); }}>
              <Text style={{ color: COLORS.text }}>Thử lại</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  if (!localPreview && !authed) {
    return (
      <AuthScreen
        onAuthSuccess={() => { void refreshSession(); }}
      />
    );
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Dynamic Ambient Background Glow shifting with Mood */}
      <AmbientGlow currentMood={currentMood} />

      {/* Main Body with Sidebar on Desktop */}
      <View style={styles.body}>
        {isDesktop && (
          <Sidebar
            page={page}
            setPage={setPage}
            collapsed={collapsed}
            setCollapsed={setCollapsed}
            currentMood={currentMood}
            userName={userName}
            items={localPreview ? previewNavItems : undefined}
            onLogout={localPreview ? undefined : handleLogout}
          />
        )}

        <ScrollView
          ref={mainScroll}
          style={styles.mainScroll}
          contentContainerStyle={[styles.mainScrollContent, !isDesktop && styles.mainScrollContentCompact]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {localPreview ? (
            <View style={styles.previewNotice}>
              <Text style={styles.previewNoticeText}>Bạn đang xem thử MoodFlow. Đăng nhập để dùng Music DNA và các mục cá nhân.</Text>
              <Pressable accessibilityRole="button" onPress={() => window.location.assign('/')}>
                <Text style={styles.previewSignIn}>Đăng nhập</Text>
              </Pressable>
            </View>
          ) : (
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 14 }}>
              <Pressable onPress={handleLogout} style={styles.topLogoutBtn}>
                <Icon name="logout" size={14} color={COLORS.danger} />
                <Text style={styles.topLogoutText}>Đăng xuất</Text>
              </Pressable>
            </View>
          )}

          {catalogLoading && (
            <Text style={{ color: COLORS.muted, marginBottom: 12 }}>
              Đang tải thư viện nhạc…
            </Text>
          )}
          {!catalogLoading && (
            <View style={{ marginBottom: 12, gap: 8 }}>
              {catalogError && (
                <Text
                  accessibilityRole="alert"
                  style={{ color: COLORS.danger }}
                >
                  {catalogError}
                </Text>
              )}
              <Pressable
                onPress={() => {
                  setCatalogLoading(true);
                  setCatalogError(null);
                  void loadMusicCatalog()
                    .then((catalog) => {
                      setTrackPool(catalog.pools);
                      setLibraryTracks(catalog.tracks);
                      setJourney(null);
                    })
                    .catch((reason: unknown) =>
                      setCatalogError(
                        reason instanceof Error
                          ? reason.message
                          : "Không tải được thư viện nhạc.",
                      ),
                    )
                    .finally(() => setCatalogLoading(false));
                }}
              >
                <Text style={{ color: COLORS.ok }}>Tải lại thư viện</Text>
              </Pressable>
            </View>
          )}
          {renderPage()}
        </ScrollView>

        <AIAssistantModal
          key={playbackOwner ?? 'signed-out'}
          open={aiOpen}
          ready={aiReady}
          setOpen={setAiOpen}
          applyFromAI={applyFromAI}
          currentMood={currentMood}
          libraryTracks={libraryTracks}
          catalogLoading={catalogLoading}
          onPlayTrack={selectTrack}
          hybridEnabled={!localPreview && authed}
          sessionKey={playbackOwner ?? undefined}
          onPlayTracks={playAssistantTracks}
          onQueueTracks={enqueueTracks}
          onCreateHybridJourney={createHybridJourney}
        />
      </View>

      <View style={[styles.dock, { paddingBottom: bottomInset }]}>
        <BottomPlayer
          onOpenNowPlaying={() => setNowPlayingModal(true)}
          onNext={handleNextTrack}
          onPrev={previousTrack}
          onFinishJourney={localPreview ? undefined : () => setFeedbackModalOpen(true)}
        />
        {!isDesktop && (
          <MobileNav page={page} setPage={setPage}
            items={localPreview ? previewNavItems : undefined}
            onLogout={localPreview ? undefined : handleLogout} />
        )}
      </View>

      {/* Full-Screen Now Playing Experience Modal */}
      {nowPlayingModal && (
        <NowPlayingModal
          track={nowPlaying}
          isPlaying={playing}
          onTogglePlay={handleTogglePlay}
          elapsedSeconds={elapsedSeconds}
          durationSeconds={durationSeconds}
          onSeek={seekTo}
          currentMood={currentMood}
          stageInfo={stageInfo ?? undefined}
          onClose={() => setNowPlayingModal(false)}
          onNext={handleNextTrack}
          onPrev={previousTrack}
        />
      )}

      {/* Generating 5-Step Animation Modal */}
      {isGenerating && (
        <GeneratingModal assistantScan={assistantScan} stepIndex={generationStep} currentMood={currentMood} />
      )}
      {!localPreview && (
        <SessionFeedbackModal
          visible={feedbackModalOpen}
          userId={userId}
          journey={journey}
          onClose={() => {
            setFeedbackModalOpen(false);
            if (logoutPending) performActualLogout();
          }}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  previewNotice: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  previewNoticeText: { color: COLORS.text, flexShrink: 1 },
  previewSignIn: { color: COLORS.ok, fontWeight: '700', padding: 4 },
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    position: "relative",
    overflow: "hidden",
  },
  body: {
    flex: 1,
    minHeight: 0,
    flexDirection: "row",
  },
  dock: {
    flexShrink: 0,
    backgroundColor: COLORS.surface,
  },
  mainScroll: {
    flex: 1,
    zIndex: 10,
  },
  mainScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 72,
  },
  mainScrollContentCompact: {
    paddingHorizontal: 12,
  },
  topLogoutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "rgba(251, 113, 133, 0.1)",
    borderWidth: 1,
    borderColor: "rgba(251, 113, 133, 0.3)",
  },
  topLogoutText: {
    color: COLORS.danger,
    fontSize: 12.5,
    fontWeight: "700",
  },
});
