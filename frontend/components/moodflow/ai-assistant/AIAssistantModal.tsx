import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  COLORS, Mood, Track, moodById, ACTIVITIES, DURATIONS, MOODS, isMoodId, isActivityId, isDurationMinutes,
} from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';
import HybridAssistantResults from './HybridAssistantResults';
import { parseMusicRequest, AIParsedResult, QUICK_PROMPTS } from '@/services/ai-prompt-parser';
import { musicReplyText, recommendMusic } from '@/services/ai-music-reply';
import { fmtMin } from '@/services/journey-generator';
import { selectionKey } from '@/services/track-selection';
import { ApiError } from '@/services/api-client';
import {
  addAssistantFavorite, AI_PROVIDER_LABELS, askHybridAssistant, isHybridUnavailable, listAssistantPlaylists,
  saveAssistantPlaylist, sendAssistantFeedback, type AssistantAction, type AssistantFeedback, type AssistantPlaylist,
  type HybridIntent, type HybridJourneyDraft, type HybridResponse,
} from '@/services/hybrid-ai';

interface AIAssistantModalProps {
  open: boolean;
  ready: boolean;
  setOpen: (o: boolean) => void;
  applyFromAI: (parsed: AIParsedResult) => void;
  currentMood: Mood;
  libraryTracks: Track[];
  catalogLoading: boolean;
  onPlayTrack: (track: Track) => void;
  hybridEnabled?: boolean;
  sessionKey?: string;
  onPlayTracks?: (tracks: Track[]) => void | Promise<void>;
  onQueueTracks?: (tracks: Track[]) => void | Promise<void>;
  onCreateHybridJourney?: (tracks: Track[], intent: HybridIntent, saveOnly?: boolean, journey?: HybridJourneyDraft,
    conversationId?: string) => void | Promise<void>;
}

interface AssistantTurn { prompt: string; reply: string }

const ACTION_MESSAGE: Record<AssistantAction, string> = {
  more: 'Gợi ý thêm 10 bài', similar: 'Thêm bài tương tự', replace: 'Đổi bài khác',
  journey: 'Tạo Music Journey', relax: 'Tìm bài gần nhất theo điều kiện hiện có',
};

function uniqueTracks(tracks: Track[]): Track[] {
  return [...new Map(tracks.map(track => [selectionKey(track), track])).values()];
}

export default function AIAssistantModal({
  open,
  ready,
  setOpen,
  applyFromAI,
  currentMood,
  libraryTracks,
  catalogLoading,
  onPlayTrack,
  hybridEnabled = false,
  sessionKey,
  onPlayTracks,
  onQueueTracks,
  onCreateHybridJourney,
}: AIAssistantModalProps) {
  const { height } = useWindowDimensions();
  const [input, setInput] = useState('');
  const [parsed, setParsed] = useState<AIParsedResult | null>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AIParsedResult['defaults'][number] | null>(null);
  const [remote, setRemote] = useState<HybridResponse>();
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [conversationExpired, setConversationExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [usingLocal, setUsingLocal] = useState(false);
  const [feedback, setFeedback] = useState<Record<string, AssistantFeedback>>({});
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<AssistantPlaylist[] | null>(null);
  const [resultRevision, setResultRevision] = useState(0);
  const [viewPlaylists, setViewPlaylists] = useState(false);
  const scope = useRef<AbortController | null>(null);
  const task = useRef(false);
  const bodyScroll = useRef<ScrollView>(null);
  const latestTurnTop = useRef(0);
  const isHybrid = hybridEnabled && !usingLocal;
  const recommendations = useMemo(() => parsed ? recommendMusic(parsed, libraryTracks) : [], [parsed, libraryTracks]);
  const duration = parsed ? DURATIONS.reduce((nearest, { id }) =>
    Math.abs(parsed.duration - id) <= Math.abs(parsed.duration - nearest) ? id : nearest, DURATIONS[0].id) : null;

  useEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    task.current = false;
    setInput('');
    setParsed(undefined);
    setError('');
    setEditing(null);
    setRemote(undefined);
    setTurns([]);
    setPendingPrompt(null);
    setConversationExpired(false);
    setBusy(false);
    setNotice('');
    setUsingLocal(false);
    setFeedback({});
    setLikedIds([]);
    setPlaylists(null);
    setViewPlaylists(false);
    return () => controller.abort();
  }, [sessionKey, hybridEnabled]);

  useEffect(() => {
    if (!open || viewPlaylists || !turns.length) return;
    const frame = requestAnimationFrame(() => {
      bodyScroll.current?.scrollTo({ y: latestTurnTop.current, animated: false });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, viewPlaylists, turns]);

  const handleLocalSend = (text: string) => {
    if (!text.trim()) return;
    setInput(text);
    setError('');
    setEditing(null);
    try {
      setParsed(parseMusicRequest(text, currentMood.id));
    } catch {
      setParsed(undefined);
      setError('Không thể xử lý lựa chọn. Vui lòng thử lại.');
    }
  };

  const run = async (work: (signal: AbortSignal) => Promise<void> | void, success?: string, prompt?: string) => {
    const signal = scope.current?.signal;
    if (!signal || signal.aborted || task.current) return;
    task.current = true;
    setBusy(true);
    setPendingPrompt(prompt ?? null);
    setError('');
    setNotice('');
    try {
      await work(signal);
      if (!signal.aborted && success) setNotice(success);
    } catch (failure) {
      if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Thao tác chưa hoàn tất. Vui lòng thử lại.');
    } finally {
      if (!signal.aborted) {
        task.current = false;
        setPendingPrompt(null);
        setBusy(false);
      }
    }
  };

  const send = (message: string, action?: AssistantAction, trackId?: string) => {
    const text = message.trim();
    if (!text || task.current || (action && conversationExpired)) return;
    if (!isHybrid) {
      handleLocalSend(text);
      return;
    }
    setInput('');
    setViewPlaylists(false);
    void run(async signal => {
      let result: HybridResponse;
      try {
        result = await askHybridAssistant({ message: text,
          conversationId: conversationExpired ? undefined : remote?.conversationId, action, trackId }, signal);
      } catch (failure) {
        if (signal.aborted) return;
        if (!remote && !action && isHybridUnavailable(failure)) {
          setUsingLocal(true);
          handleLocalSend(text);
          setNotice('Đang dùng trợ lý theo quy tắc.');
          return;
        }
        if (!action) setInput(draft => draft || text);
        if (failure instanceof ApiError && failure.code === 'AI_CONVERSATION_UNAVAILABLE' && remote) {
          setConversationExpired(true);
          throw new Error('Phiên trò chuyện đã hết hạn. Gửi câu hỏi để bắt đầu phiên mới.');
        }
        throw failure;
      }
      if (signal.aborted) return;
      const old = remote?.tracks ?? [];
      if (action === 'more' || action === 'similar' || (action === 'relax' && old.length)) {
        result = { ...result, tracks: uniqueTracks([...old, ...result.tracks]).slice(-100) };
      } else if (action === 'replace' && trackId && old.some(track => track.id === trackId)) {
        const replacement = result.tracks.find(track => !old.some(item => selectionKey(item) === selectionKey(track)));
        result = { ...result, tracks: old.map(track => track.id === trackId && replacement ? replacement : track) };
      } else {
        setResultRevision(value => value + 1);
      }
      setRemote(result);
      setTurns(previous => [...(conversationExpired ? [] : previous.slice(-5)), { prompt: text, reply: result.message }]);
      setConversationExpired(false);
    }, undefined, text);
  };

  const startOver = () => {
    setInput('');
    setRemote(undefined);
    setTurns([]);
    setConversationExpired(false);
    setResultRevision(value => value + 1);
    setError('');
    setNotice('');
    setViewPlaylists(false);
  };

  const launchJourney = (tracks: Track[], intent: HybridIntent) => {
    if (!remote || !onCreateHybridJourney) return;
    const trackIds = tracks.flatMap(track => track.id ? [track.id] : []);
    void run(async signal => {
      const result = await askHybridAssistant({ message: ACTION_MESSAGE.journey, action: 'journey',
        conversationId: remote.conversationId, selection: {
          durationMinutes: intent.duration_minutes, currentMood: intent.current_mood, targetMood: intent.target_mood,
          activity: intent.activity, trackIds,
        },
      }, signal);
      if (signal.aborted) return;
      if (!result.tracks.length || result.journey === null || result.intent.needs_clarification) {
        setRemote({ ...result, tracks: remote.tracks });
        setTurns(previous => [...previous.slice(-5), { prompt: ACTION_MESSAGE.journey, reply: result.message }]);
        return;
      }
      await onCreateHybridJourney(result.tracks, result.intent, false, result.journey, result.conversationId);
      if (!signal.aborted) setOpen(false);
    }, undefined, ACTION_MESSAGE.journey);
  };

  const showPlaylists = () => {
    setViewPlaylists(true);
    void run(async signal => {
      const result = await listAssistantPlaylists(signal);
      if (!signal.aborted) setPlaylists(result);
    });
  };

  const close = () => {
    setEditing(null);
    setOpen(false);
  };

  if (!open) {
    return (
      <View style={styles.overlay} pointerEvents="box-none">
        <Pressable
          onPress={() => setOpen(true)}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel="Mở trợ lý AI"
          style={[
            styles.floatingBtn,
            {
              shadowColor: currentMood.colors[0],
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.5,
              shadowRadius: 16,
            },
          ]}
        >
          <LinearGradient colors={currentMood.colors} style={styles.floatingGradient}>
            <Icon name="sparkles" size={21} color="#0A0D16" />
          </LinearGradient>
        </Pressable>
      </View>
    );
  }

  const showLatestTurn = isHybrid && !viewPlaylists;
  const latestPrompt = showLatestTurn ? pendingPrompt ?? turns.at(-1)?.prompt : undefined;
  const latestReply = showLatestTurn && !pendingPrompt ? remote?.message : undefined;

  const panel = (
    <View style={styles.popover}>
      {/* Header */}
      <View style={styles.popoverHeader}>
        <View style={styles.popoverTitleRow}>
          <Icon name="sparkles" size={16} color="#67E8F9" />
          <Text style={styles.popoverTitle}>MoodFlow AI</Text>
        </View>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Đóng trợ lý AI" style={styles.closeBtn}>
          <Icon name="close" size={16} color={COLORS.faint} />
        </Pressable>
      </View>

      {/* Body */}
      <ScrollView ref={bodyScroll} style={styles.popoverBody} contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled">
        {isHybrid && (
          <View style={styles.toolbar}>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.toolbarButton}
              onPress={viewPlaylists ? () => setViewPlaylists(false) : showPlaylists}>
              <Text style={styles.link}>{viewPlaylists ? 'Về trợ lý' : 'Playlist đã lưu'}</Text>
            </Pressable>
            {!!remote && <Pressable accessibilityRole="button" disabled={busy} onPress={startOver} style={styles.toolbarButton}>
              <Text style={styles.link}>Cuộc trò chuyện mới</Text>
            </Pressable>}
          </View>
        )}

        {isHybrid && viewPlaylists ? (
          <View style={styles.resultList}>
            {playlists?.map(playlist => (
              <Pressable key={playlist.id} accessibilityRole="button" accessibilityLabel={`Phát ${playlist.title}`}
                disabled={busy || !playlist.tracks.length} onPress={() => void run(() => onPlayTracks
                  ? onPlayTracks(playlist.tracks) : onPlayTrack(playlist.tracks[0]))} style={styles.trackButton}>
                <Icon name="play" size={15} color={COLORS.ok} />
                <View style={styles.trackInfo}>
                  <Text style={styles.trackTitle}>{playlist.title}</Text>
                  <Text style={styles.trackArtist}>{playlist.tracks.length} bài</Text>
                </View>
              </Pressable>
            ))}
            {playlists?.length === 0 && <Text style={styles.hintText}>Chưa có playlist đã lưu.</Text>}
          </View>
        ) : isHybrid && remote ? (
          <>
            {turns.slice(-4, -1).map((turn, index) => (
              <View key={index} style={styles.pastTurn}>
                <Text style={styles.userText}>{turn.prompt}</Text>
                <Text style={styles.previousReply}>{turn.reply}</Text>
              </View>
            ))}
            <View onLayout={({ nativeEvent: { layout } }) => {
              if (latestTurnTop.current !== layout.y) {
                latestTurnTop.current = layout.y;
                bodyScroll.current?.scrollTo({ y: layout.y, animated: false });
              }
            }}>
            <HybridAssistantResults key={resultRevision} response={remote} busy={busy || conversationExpired} likedIds={likedIds}
              feedback={feedback} onPlayTrack={onPlayTrack} onPlayTracks={onPlayTracks} onQueueTracks={onQueueTracks}
              onAction={(action, trackId) => send(action === 'relax' ? remote.relaxLabel || ACTION_MESSAGE.relax : ACTION_MESSAGE[action], action, trackId)}
              onJob={(job, success) => void run(job, success)}
              onJourney={onCreateHybridJourney ? launchJourney : undefined}
              onFavorite={track => void run(async signal => {
                if (!track.id || !await addAssistantFavorite(track, signal)) {
                  throw new Error('Không xác nhận được bài yêu thích.');
                }
                const id = track.id;
                if (!signal.aborted) setLikedIds(ids => [...new Set([...ids, id])]);
              }, 'Đã thêm vào yêu thích.')}
              onFeedback={(track, rating) => void run(async signal => {
                const id = track.id;
                if (!id) return;
                const persisted = await sendAssistantFeedback(remote.conversationId, id, rating, signal);
                if (signal.aborted) return;
                setFeedback(previous => ({ ...previous, [id]: rating }));
                if (rating === 'dislike') setRemote(previous => previous && { ...previous, tracks: previous.tracks.filter(item => item.id !== id) });
                setNotice(persisted ? 'Đã ghi nhận phản hồi.' : 'Đã ghi nhận phản hồi cho cuộc trò chuyện này.');
              })}
              onSavePlaylist={(tracks, title) => void run(async signal => {
                const ids = tracks.flatMap(track => track.id ? [track.id] : []);
                const saved = await saveAssistantPlaylist(remote.conversationId, title, ids, signal);
                if (!signal.aborted) setPlaylists(previous => [saved, ...(previous ?? []).filter(item => item.id !== saved.id)]);
              }, 'Đã lưu playlist.')}
            />
            <Text style={styles.providerLabel}>{AI_PROVIDER_LABELS[remote.provider]}</Text>
            </View>
          </>
        ) : <>
        {!parsed && <View style={styles.recommendations}>
          {QUICK_PROMPTS.map(prompt => (
            <Pressable key={prompt} accessibilityRole="button" disabled={busy} onPress={() => send(prompt)} style={styles.trackButton}>
              <Text style={styles.trackTitle}>{prompt}</Text>
            </Pressable>
          ))}
        </View>}
        {!parsed ? (
          <Text style={styles.hintText} accessibilityLiveRegion="polite">
            {parsed === null
              ? 'Mình có thể gợi ý nhạc theo tâm trạng và hoạt động. Bạn muốn nghe nhạc để thư giãn, dễ ngủ hay tập trung?'
              : 'Hỏi về nhạc hoặc kể mình nghe bạn đang cảm thấy thế nào.'}
          </Text>
        ) : (
          <View style={styles.resultList}>
            <Text style={styles.replyText} accessibilityLiveRegion="polite">{musicReplyText(parsed)}</Text>
            {recommendations.length ? (
              <View style={styles.recommendations}>
                {recommendations.map(track => (
                  <Pressable key={selectionKey(track)} onPress={() => onPlayTrack(track)} accessibilityRole="button"
                    accessibilityLabel={`Phát ${track.title} của ${track.artist}`} style={styles.trackButton}>
                    <Icon name="play" size={15} color={COLORS.ok} />
                    <View style={styles.trackInfo}>
                      <Text style={styles.trackTitle}>{track.title}</Text>
                      <Text style={styles.trackArtist}>{track.artist}</Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.hintText}>{catalogLoading ? 'Đang tải bài hát từ kho nhạc…' : 'Kho nhạc hiện chưa có bài phù hợp để phát.'}</Text>
            )}
            {([
              { key: 'mood', label: 'Tâm trạng hiện tại', options: MOODS },
              { key: 'activity', label: 'Hoạt động', options: ACTIVITIES },
              { key: 'goal', label: 'Mục tiêu', options: MOODS },
              { key: 'duration', label: 'Thời lượng', options: DURATIONS },
            ] as const).map(({ key, label, options }) => {
              const selected = key === 'duration' ? duration : parsed[key];
              return <View key={key} style={styles.field}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: editing === key }}
                  onPress={() => setEditing(editing === key ? null : key)} style={styles.resultRow}>
                  <Text style={styles.resultLabel}>{label}{parsed.defaults.includes(key) ? ' · mặc định' : ''}</Text>
                  <Text style={styles.resultVal}>{options.find(option => option.id === selected)?.label} · Đổi</Text>
                </Pressable>
                {editing === key && options.map(option => (
                  <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: option.id === selected }}
                    style={styles.trackButton} onPress={() => {
                      setParsed({ ...parsed, [key]: option.id, defaults: parsed.defaults.filter(field => field !== key) });
                      setEditing(null);
                    }}>
                    <Text style={styles.trackTitle}>{option.label}</Text>
                  </Pressable>
                ))}
              </View>;
            })}
            {duration !== null && duration !== parsed.duration && <Text style={styles.hintText}>
              Bạn yêu cầu {fmtMin(parsed.duration)}. App chọn mốc gần nhất là {fmtMin(duration)}.
            </Text>}

            <Pressable
              onPress={() => {
                if (!isMoodId(parsed.mood) || !isMoodId(parsed.goal)
                  || !isActivityId(parsed.activity) || !isDurationMinutes(duration)) {
                  setError('Lựa chọn không hợp lệ. Vui lòng thử lại.');
                  return;
                }
                applyFromAI({ ...parsed, duration });
                close();
                setParsed(undefined);
                setInput('');
                setError('');
              }}
              accessibilityRole="button"
              style={styles.applyBtnWrap}
            >
              <LinearGradient
                colors={moodById(parsed.goal).colors}
                style={styles.applyBtnGradient}
              >
                <Text style={styles.applyBtnText}>Tạo Music Journey</Text>
              </LinearGradient>
            </Pressable>
          </View>
        )}
        </>}
      </ScrollView>

      {(latestPrompt || latestReply || busy || notice || error) ? (
        <View style={styles.status}>
          {!!latestPrompt && <Text numberOfLines={2} style={styles.userText}>{latestPrompt}</Text>}
          {!!latestReply && <Text accessibilityLiveRegion="polite" numberOfLines={4} style={styles.latestReply}>{latestReply}</Text>}
          {busy && <View style={styles.statusRow}>
            <ActivityIndicator color={COLORS.ok} size="small" />
            <Text accessibilityLiveRegion="polite" style={styles.link}>{pendingPrompt ? 'Đang trả lời…' : 'MoodFlow đang xử lý…'}</Text>
          </View>}
          {!!notice && <Text accessibilityLiveRegion="polite" style={styles.link}>{notice}</Text>}
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        </View>
      ) : null}

      {/* Input row */}
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel="Mô tả cho trợ lý AI"
          value={input}
          maxLength={1000}
          onChangeText={setInput}
          onSubmitEditing={({ nativeEvent }) => send(nativeEvent.text)}
          returnKeyType="send"
          placeholder="Mình đang mệt, cần tập trung để học…"
          placeholderTextColor={COLORS.faint}
          style={styles.input}
        />
        <Pressable onPress={() => send(input)} disabled={busy || !input.trim()} accessibilityRole="button"
          accessibilityState={{ disabled: busy || !input.trim() }} accessibilityLabel="Gửi mô tả cho AI"
          style={[styles.sendBtn, (busy || !input.trim()) && styles.disabled]}>
          <Icon name="send" size={14} color="#FFF" />
        </Pressable>
      </View>
    </View>
  );

  return height < 440 ? (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={styles.modalBackdrop}>{panel}</View>
    </Modal>
  ) : (
    <View style={styles.overlay} pointerEvents="box-none">{panel}</View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 8,
    right: 12,
    bottom: 10,
    left: 12,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    zIndex: 30,
  },
  floatingBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
  },
  floatingGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    backgroundColor: 'rgba(7, 10, 18, 0.72)',
  },
  popover: {
    width: '100%',
    maxWidth: 340,
    maxHeight: '100%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 30,
  },
  popoverHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  popoverTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  popoverTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.text,
  },
  closeBtn: {
    padding: 4,
  },
  popoverBody: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 0,
  },
  bodyContent: {
    padding: 16,
  },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 10 },
  toolbarButton: { paddingVertical: 5 },
  link: { color: COLORS.ok, fontSize: 12 },
  providerLabel: { color: COLORS.faint, marginTop: 10, fontSize: 11 },
  pastTurn: { gap: 4, borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 8, marginBottom: 8 },
  userText: { color: COLORS.ok, fontSize: 13, lineHeight: 19 },
  latestReply: { color: COLORS.text, fontSize: 14, lineHeight: 20 },
  previousReply: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  status: { paddingHorizontal: 12, paddingVertical: 8, gap: 4, borderTopWidth: 1, borderTopColor: COLORS.border },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  error: { color: COLORS.danger, fontSize: 12, lineHeight: 18 },
  disabled: { opacity: 0.55 },
  hintText: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 20,
  },
  resultList: {
    gap: 8,
  },
  replyText: { color: COLORS.text, fontSize: 14, lineHeight: 21 },
  recommendations: { gap: 6, marginVertical: 4 },
  trackButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surface2,
  },
  trackInfo: { flex: 1, minWidth: 0 },
  trackTitle: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  trackArtist: { color: COLORS.muted, fontSize: 12 },
  field: { gap: 5 },
  resultRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  resultLabel: {
    fontSize: 13,
    color: COLORS.faint,
  },
  resultVal: {
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
  },
  applyBtnWrap: {
    borderRadius: 11,
    overflow: 'hidden',
    marginTop: 8,
  },
  applyBtnGradient: {
    paddingVertical: 11,
    alignItems: 'center',
  },
  applyBtnText: {
    color: '#0A0D16',
    fontWeight: '800',
    fontSize: 13,
  },
  inputRow: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: COLORS.text,
    fontSize: 13,
  },
  sendBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
