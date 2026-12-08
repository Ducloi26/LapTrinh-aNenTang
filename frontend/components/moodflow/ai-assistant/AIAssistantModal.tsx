import React, { useMemo, useState } from 'react';
import {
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
import { parseMusicRequest, AIParsedResult, QUICK_PROMPTS } from '@/services/ai-prompt-parser';
import { musicReplyText, recommendMusic } from '@/services/ai-music-reply';
import { fmtMin } from '@/services/journey-generator';
import { selectionKey } from '@/services/track-selection';

interface AIAssistantModalProps {
  open: boolean;
  ready: boolean;
  setOpen: (o: boolean) => void;
  applyFromAI: (parsed: AIParsedResult) => void;
  currentMood: Mood;
  libraryTracks: Track[];
  catalogLoading: boolean;
  onPlayTrack: (track: Track) => void;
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
}: AIAssistantModalProps) {
  const { height } = useWindowDimensions();
  const [input, setInput] = useState('');
  const [parsed, setParsed] = useState<AIParsedResult | null>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AIParsedResult['defaults'][number] | null>(null);
  const recommendations = useMemo(() => parsed ? recommendMusic(parsed, libraryTracks) : [], [parsed, libraryTracks]);
  const duration = parsed ? DURATIONS.reduce((nearest, { id }) =>
    Math.abs(parsed.duration - id) <= Math.abs(parsed.duration - nearest) ? id : nearest, DURATIONS[0].id) : null;

  const handleSend = (text: string) => {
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
      <ScrollView style={styles.popoverBody} contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled">
        {!parsed && <View style={styles.recommendations}>
          {QUICK_PROMPTS.map(prompt => (
            <Pressable key={prompt} accessibilityRole="button" onPress={() => handleSend(prompt)} style={styles.trackButton}>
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
        {error ? <Text accessibilityRole="alert" style={{ color: COLORS.danger }}>{error}</Text> : null}
      </ScrollView>

      {/* Input row */}
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel="Mô tả cho trợ lý AI"
          value={input}
          maxLength={1000}
          onChangeText={setInput}
          onSubmitEditing={() => handleSend(input)}
          placeholder="Mình đang mệt, cần tập trung để học…"
          placeholderTextColor={COLORS.faint}
          style={styles.input}
        />
        <Pressable onPress={() => handleSend(input)} accessibilityRole="button" accessibilityLabel="Gửi mô tả cho AI" style={styles.sendBtn}>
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
