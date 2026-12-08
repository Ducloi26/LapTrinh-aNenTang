import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  AppState,
} from 'react-native';
import {
  COLORS,
  TRACK_POOL,
  moodById,
  Track,
} from '@/constants/moodflow';
import { generateJourney, restoreJourney, Journey, Stage } from '@/services/journey-generator';
import { AIParsedResult } from '@/services/ai-prompt-parser';
import { playScan } from '@/services/scan-audio';
import { audioSynth } from '@/services/audio-service';

// Shared Layout Components
import Icon from '@/components/moodflow/shared/Icon';
import Sidebar from '@/components/moodflow/shared/Sidebar';
import MobileNav from '@/components/moodflow/shared/MobileNav';
import AmbientGlow from '@/components/moodflow/shared/AmbientGlow';

// Feature Pages
import HomePage from '@/components/moodflow/home/HomePage';
import JourneyPage from '@/components/moodflow/journey/JourneyPage';
import MusicDNAPage from '@/components/moodflow/music-dna/MusicDNAPage';
import DiscoverPage from '@/components/moodflow/discover/DiscoverPage';
import MyMusicPage from '@/components/moodflow/my-music/MyMusicPage';
import CommunityPage from '@/components/moodflow/community/CommunityPage';
import StatisticsPage from '@/components/moodflow/statistics/StatisticsPage';
import SettingsPage from '@/components/moodflow/settings/SettingsPage';

// Modals & Player
import BottomPlayer from '@/components/moodflow/player/BottomPlayer';
import NowPlayingModal from '@/components/moodflow/player/NowPlayingModal';
import AIAssistantModal from '@/components/moodflow/ai-assistant/AIAssistantModal';
import GeneratingModal from '@/components/moodflow/ai-assistant/GeneratingModal';
import SessionFeedbackModal from '@/components/moodflow/statistics/SessionFeedbackModal';

// Auth Screen
import AuthScreen from '@/app/auth';
import { supabase } from '@/lib/supabase';
import { getCurrentUserProfile } from '@/services/mood-service';

export default function MoodFlowMain() {
  const [authed, setAuthed] = useState(true);
  const [userName, setUserName] = useState('Người nghe');
  const [userId, setUserId] = useState<string>('guest');
  const [userRole, setUserRole] = useState<'user' | 'admin'>('user');

  // Kiểm tra session từ Backend JWT hoặc Supabase Cloud
  React.useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      const savedUser = localStorage.getItem('moodflow_user');
      const savedToken = localStorage.getItem('moodflow_token');
      if (savedToken && savedUser) {
        try {
          const u = JSON.parse(savedUser);
          if (u?.displayName) setUserName(u.displayName);
          if (u?.id) setUserId(u.id);
          if (u?.role) setUserRole(u.role);
          setAuthed(true);
        } catch (e) {}
      }
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setAuthed(true);
        if (session.user.id) setUserId(session.user.id);
        getCurrentUserProfile().then((prof) => {
          if (prof?.displayName) setUserName(prof.displayName);
        });
      }
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setAuthed(true);
        if (session.user.id) setUserId(session.user.id);
        getCurrentUserProfile().then((prof) => {
          if (prof?.displayName) setUserName(prof.displayName);
        });
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // App Navigation & Responsive
  const [page, setPage] = useState('home');
  const [collapsed, setCollapsed] = useState(false);
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  // Modals & Assistant
  const [aiOpen, setAiOpen] = useState(false);
  const [nowPlayingModal, setNowPlayingModal] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState(0);

  // App State: Mood selection & generated journey
  const [state, setState] = useState({
    moodFrom: 'deep_focus',
    moodTo: 'calm_unwind',
    activity: 'deep_work',
    duration: 30,
  });

  const [journey, setJourney] = useState<Journey | null>(() =>
    generateJourney({
      moodFrom: moodById('deep_focus'),
      moodTo: moodById('calm_unwind'),
      activity: 'deep_work',
      duration: 30,
    })
  );

  // Music Playback state
  const [nowPlaying, setNowPlaying] = useState<Track | null>(
    () => TRACK_POOL.acknowledge?.[0] || null
  );
  const [stageInfo, setStageInfo] = useState({
    index: 0,
    total: 4,
    title: 'Khởi đầu & Thấu cảm',
  });
  const [playing, setPlaying] = useState(false);

  // Cảnh báo người dùng trước khi đóng tab/tắt app khi đang nghe
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const handleBeforeUnload = (e: any) => {
        if (playing) {
          e.preventDefault();
          e.returnValue = 'Bạn có muốn đánh giá phiên trị liệu âm nhạc trước khi rời đi?';
          return e.returnValue;
        }
      };
      window.addEventListener('beforeunload', handleBeforeUnload);
      return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }
  }, [playing]);

  const currentMood = moodById(state.moodFrom);

  const [scanMood, setScanMood] = useState<string | null>(null);
  const [journeyVersion, setJourneyVersion] = useState(0);
  const generation = React.useRef<{ cancel: () => void } | null>(null);
  React.useEffect(() => () => generation.current?.cancel(), []);

  const triggerGenerateJourney = (customState?: typeof state, assistantMusic?: AIParsedResult['music']) => {
    if (generation.current) return;
    const activeState = customState ?? state;
    let step = 0;
    let scan: ReturnType<typeof playScan> | undefined;
    let audioDeadline: ReturnType<typeof setTimeout>;
    let interval: ReturnType<typeof setInterval>;
    let finishTimer: ReturnType<typeof setTimeout>;
    let background: ReturnType<typeof AppState.addEventListener> | undefined;
    const cancel = () => {
      clearInterval(interval);
      clearTimeout(finishTimer);
      background?.remove();
      clearTimeout(audioDeadline);
      scan?.stop();
      generation.current = null;
    };
    generation.current = { cancel };
    setScanMood(customState?.moodFrom ?? null);
    setIsGenerating(true);
    setGenerationStep(0);
    if (customState) {
      if (audioSynth.playing) {
        audioSynth.pause();
        setPlaying(false);
      }
      try {
        scan = playScan();
      } catch {
        // The visual scan still completes when audio output is unavailable.
      }
      background = AppState.addEventListener('change', status => {
        if (status === 'background') {
          cancel();
          setIsGenerating(false);
        }
      });
    }

    interval = setInterval(() => {
      step += 1;
      setGenerationStep(step);
      if (step === 4) clearInterval(interval);
    }, 600);
    finishTimer = setTimeout(async () => {
      if (scan) {
        // Allow a slow local asset load, with a deadline for interrupted native playback.
        await Promise.race([
          scan.finished,
          new Promise<void>(resolve => { audioDeadline = setTimeout(resolve, 3500); }),
        ]);
        if (generation.current?.cancel !== cancel) return;
        clearTimeout(audioDeadline);
      }
      cancel();
      const from = moodById(activeState.moodFrom);
      const to = moodById(activeState.moodTo);
      const j = generateJourney({
        moodFrom: from,
        moodTo: to,
        activity: activeState.activity,
        duration: activeState.duration,
        assistantMusic,
      });
      if (customState) setState(activeState);
      setJourneyVersion(version => version + 1);
      setJourney(j);
      setIsGenerating(false);
      setPage('journey');
      const first = j.stages[0]?.tracks[0];
      if (first) {
        setNowPlaying(first);
        setStageInfo({
          index: 0,
          total: j.stages.length,
          title: j.stages[0].title,
        });
        setPlaying(true);
        audioSynth.play();
      }

      // TỰ ĐỘNG LƯU VÀO CSDL BACKEND KHI TẠO HÀNH TRÌNH (GẮN VỚI USER ID)
      try {
        const token = typeof localStorage !== 'undefined' ? localStorage.getItem('moodflow_token') : null;
        const savedUserStr = typeof localStorage !== 'undefined' ? localStorage.getItem('moodflow_user') : null;
        let currentUserId = 'guest';
        if (savedUserStr) {
          try {
            const u = JSON.parse(savedUserStr);
            if (u?.id) currentUserId = u.id;
          } catch (e) {}
        }

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        await fetch('http://localhost:5000/api/journeys', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: `${from.emoji} ${from.label} ➔ ${to.emoji} ${to.label}`,
            moodFrom: from,
            moodTo: to,
            activity: j.activityLabel || activeState.activity,
            duration: j.totalMin,
            stages: j.stages,
            userId: currentUserId,
            userName: userName || 'Người nghe',
          }),
        });
      } catch (err) {
        console.error('Lỗi tự động lưu hành trình vào CSDL:', err);
      }
    }, 3500);
  };

  const handlePlayTrack = (track: Track, stage?: Stage, stageIndex?: number) => {
    setNowPlaying(track);
    if (stage && stageIndex !== undefined && journey) {
      setStageInfo({
        index: stageIndex,
        total: journey.stages.length,
        title: stage.title,
      });
    }
    setPlaying(true);
    audioSynth.play();
  };

  const handleTogglePlay = () => {
    if (playing) {
      audioSynth.pause();
      setPlaying(false);
    } else {
      audioSynth.play();
      setPlaying(true);
    }
  };

  // Danh sách phẳng tất cả bài hát và giai đoạn trong Hành trình hiện tại
  const allJourneyTracks = useMemo(() => {
    if (!journey || !journey.stages) return [];
    const list: { track: Track; stage: Stage; stageIndex: number }[] = [];
    journey.stages.forEach((stg, sIdx) => {
      stg.tracks?.forEach((trk) => {
        list.push({ track: trk, stage: stg, stageIndex: sIdx });
      });
    });
    return list;
  }, [journey]);

  // Chuyển sang bài tiếp theo (tự động chuyển giai đoạn 1 -> 2 -> 3 -> 4)
  const handleNextTrack = () => {
    if (allJourneyTracks.length === 0) return;
    const currentIndex = allJourneyTracks.findIndex(
      (item) => item.track.id === nowPlaying?.id || item.track.title === nowPlaying?.title
    );

    // KHI NGƯỜI DÙNG NGHE XONG BÀI CUỐI CÙNG CỦA HÀNH TRÌNH 4 GIAI ĐOẠN:
    const isLastTrack = currentIndex === allJourneyTracks.length - 1;
    if (isLastTrack) {
      audioSynth.pause();
      setPlaying(false);
      setFeedbackModalOpen(true); // TỰ ĐỘNG HIỆN POP-UP ĐÁNH GIÁ CẢM XÚC!
      return;
    }

    const nextIndex =
      currentIndex >= 0 && currentIndex < allJourneyTracks.length - 1
        ? currentIndex + 1
        : 0;
    const nextItem = allJourneyTracks[nextIndex];
    if (nextItem) {
      handlePlayTrack(nextItem.track, nextItem.stage, nextItem.stageIndex);
    }
  };

  // Quay lại bài trước đó
  const handlePrevTrack = () => {
    if (allJourneyTracks.length === 0) return;
    const currentIndex = allJourneyTracks.findIndex(
      (item) => item.track.id === nowPlaying?.id || item.track.title === nowPlaying?.title
    );
    const prevIndex =
      currentIndex > 0 ? currentIndex - 1 : allJourneyTracks.length - 1;
    const prevItem = allJourneyTracks[prevIndex];
    if (prevItem) {
      handlePlayTrack(prevItem.track, prevItem.stage, prevItem.stageIndex);
    }
  };

  const applyFromAI = (parsed: AIParsedResult) => {
    const next = {
      moodFrom: parsed.mood,
      moodTo: parsed.goal,
      activity: parsed.activity,
      duration: parsed.duration,
    };
    triggerGenerateJourney(next, parsed.music);
  };

  const openSavedJourney = (record: Parameters<typeof restoreJourney>[0]) => {
    const selected = restoreJourney(record);
    setJourney(selected);
    setPage('journey');
    const first = selected.stages[0]?.tracks[0];
    if (first) {
      setNowPlaying(first);
      setStageInfo({ index: 0, total: selected.stages.length, title: selected.stages[0].title });
      setPlaying(true);
      audioSynth.play();
    }
  };

  // Switch page content
  const pageContent = useMemo(() => {
    switch (page) {
      case 'home':
        return (
          <HomePage
            state={state}
            setState={setState}
            onCreateJourney={() => triggerGenerateJourney()}
            onOpenAI={() => setAiOpen(true)}
            userName={userName}
          />
        );
      case 'journey':
        return (
          <JourneyPage
            key={journeyVersion}
            journey={journey}
            onPlayTrack={handlePlayTrack}
          />
        );
      case 'dna':
        return <MusicDNAPage />;
      case 'discover':
        return <DiscoverPage />;
      case 'mymusic':
        return (
          <MyMusicPage
            onPlayTrack={handlePlayTrack}
            onSelectJourney={openSavedJourney}
            onGoToHome={() => setPage('home')}
          />
        );
      case 'community':
        return (
          <CommunityPage
            onSelectJourney={openSavedJourney}
            userId={userId}
            userName={userName}
            userRole={userRole}
          />
        );
      case 'stats':
        return (
          <StatisticsPage
            userId={userId}
            userName={userName}
            currentJourney={journey}
          />
        );
      case 'settings':
        return (
          <SettingsPage
            onLogout={() => {
              audioSynth.pause();
              setAuthed(false);
            }}
            userName={userName}
          />
        );
      default:
        return null;
    }
  }, [journeyVersion, page, state, journey, userName, playing]);

  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);

  const performActualLogout = async () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem('moodflow_token');
      localStorage.removeItem('moodflow_user');
    }
    try {
      await supabase.auth.signOut();
    } catch (e) {}
    audioSynth.pause();
    setPlaying(false);
    setAuthed(false);
    setLogoutPending(false);
  };

  const handleLogout = () => {
    // Khi người dùng bấm đăng xuất hoặc tắt app: Bật Pop-up đánh giá cảm xúc & lưu CSDL
    setLogoutPending(true);
    setFeedbackModalOpen(true);
  };

  // If user is not logged in, render AuthScreen
  if (!authed) {
    return (
      <AuthScreen
        onAuthSuccess={(name) => {
          setUserName(name || 'Người nghe');
          setAuthed(true);
        }}
      />
    );
  }

  return (
    <View style={styles.root}>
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
            onLogout={handleLogout}
          />
        )}

        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={[
            styles.mainScrollContent,
            { paddingBottom: isDesktop ? 120 : 160 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Quick Logout Button */}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 14 }}>
            <Pressable onPress={handleLogout} style={styles.topLogoutBtn}>
              <Icon name="logout" size={14} color={COLORS.danger} />
              <Text style={styles.topLogoutText}>Đăng xuất</Text>
            </Pressable>
          </View>

          {pageContent}
        </ScrollView>
      </View>

      {/* Mobile Navigation Bar */}
      {!isDesktop && (
        <MobileNav page={page} setPage={setPage} onLogout={handleLogout} />
      )}

      {/* Floating AI Assistant Button & Popover */}
      <AIAssistantModal
        open={aiOpen}
        setOpen={setAiOpen}
        applyFromAI={applyFromAI}
        currentMood={currentMood}
      />

      {/* Persistent Bottom Music Player */}
      <BottomPlayer
        nowPlaying={nowPlaying}
        playing={playing}
        setPlaying={handleTogglePlay}
        stageInfo={stageInfo}
        onOpenNowPlaying={() => setNowPlayingModal(true)}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onFinishJourney={() => setFeedbackModalOpen(true)}
      />

      {/* Full-Screen Now Playing Experience Modal */}
      {nowPlayingModal && (
        <NowPlayingModal
          track={nowPlaying}
          isPlaying={playing}
          onTogglePlay={handleTogglePlay}
          currentMood={currentMood}
          stageInfo={stageInfo}
          onClose={() => setNowPlayingModal(false)}
          onNext={handleNextTrack}
          onPrev={handlePrevTrack}
        />
      )}

      {/* Generating 5-Step Animation Modal */}
      {isGenerating && (
        <GeneratingModal
          assistantScan={scanMood !== null}
          stepIndex={generationStep}
          currentMood={scanMood ? moodById(scanMood) : currentMood}
        />
      )}

      {/* Pop-up Đánh giá Cảm xúc khi thoát app / Đăng xuất */}
      <SessionFeedbackModal
        visible={feedbackModalOpen}
        onClose={() => {
          setFeedbackModalOpen(false);
          if (logoutPending) {
            performActualLogout();
          }
        }}
        onFeedbackSubmitted={() => {
          setFeedbackModalOpen(false);
          if (logoutPending) {
            performActualLogout();
          }
        }}
        userId={userId}
        journey={journey}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
    position: 'relative',
    overflow: 'hidden',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  mainScroll: {
    flex: 1,
    zIndex: 10,
  },
  mainScrollContent: {
    paddingHorizontal: 24,
    paddingTop: 20,
  },
  topLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(251, 113, 133, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.3)',
  },
  topLogoutText: {
    color: COLORS.danger,
    fontSize: 12.5,
    fontWeight: '700',
  },
});
