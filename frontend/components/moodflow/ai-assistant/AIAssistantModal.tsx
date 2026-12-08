import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  useWindowDimensions,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, Mood, moodById, MOODS, DURATIONS, ACTIVITIES } from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';
import { parsePrompt, AIParsedResult, QUICK_PROMPTS } from '@/services/ai-prompt-parser';
import { fmtMin } from '@/services/journey-generator';

interface AIAssistantModalProps {
  open: boolean;
  setOpen: (o: boolean) => void;
  applyFromAI: (parsed: AIParsedResult) => void;
  currentMood: Mood;
}

export default function AIAssistantModal({
  open,
  setOpen,
  applyFromAI,
  currentMood,
}: AIAssistantModalProps) {
  const [input, setInput] = useState('');
  const [parsed, setParsed] = useState<AIParsedResult | null>(null);

  const [editing, setEditing] = useState<AIParsedResult['defaults'][number] | null>(null);
  const { height } = useWindowDimensions();
  const inputRef = React.useRef<TextInput>(null);
  const pendingJourney = React.useRef<AIParsedResult | null>(null);
  function preview(text: string) {
    setInput(text);
    setEditing(null);
    setParsed(text.trim() ? parsePrompt(text) : null);
  }
  function close() {
    preview('');
    setOpen(false);
  }
  const fields = parsed ? [
    { key: 'mood', label: 'Tâm trạng hiện tại', options: MOODS },
    { key: 'goal', label: 'Mục tiêu', options: MOODS },
    { key: 'activity', label: 'Hoạt động', options: ACTIVITIES },
    { key: 'duration', label: 'Thời lượng', options: DURATIONS.some(d => d.id === parsed.duration)
      ? DURATIONS : [...DURATIONS, { id: parsed.duration, label: fmtMin(parsed.duration) }] },
  ] as const : [];

  return (
    <>
      <Pressable
        accessibilityLabel="Mở trợ lý tâm trạng" accessibilityRole="button" onPress={() => setOpen(true)}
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
      <Modal visible={open} transparent animationType="none" accessibilityLabel="Trợ lý tâm trạng"
        onShow={() => inputRef.current?.focus()} onRequestClose={close}
        onDismiss={() => {
          if (pendingJourney.current) {
            const next = pendingJourney.current;
            pendingJourney.current = null;
            applyFromAI(next);
          }
        }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[styles.overlay, Platform.OS === 'web' && { height, flex: undefined }]}>
          <View style={styles.popover}>
            {/* Header */}
            <View style={styles.popoverHeader}>
              <View style={styles.popoverTitleRow}>
                <Icon name="sparkles" size={16} color="#67E8F9" />
                <Text style={styles.popoverTitle}>MoodFlow AI</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={close} accessibilityLabel="Đóng trợ lý" style={styles.closeBtn}>
                <Icon name="close" size={16} color={COLORS.faint} />
              </Pressable>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.popoverBody}>
              <Text style={styles.hintText}>Mô tả tâm trạng hoặc chọn một gợi ý.</Text>
              {QUICK_PROMPTS.map(prompt => (
                <Pressable key={prompt} accessibilityRole="button" style={styles.choice} onPress={() => preview(prompt)}>
                  <Text style={styles.resultVal}>{prompt}</Text>
                </Pressable>
              ))}
              {parsed && (
                <View style={styles.resultList}>
                  {fields.map(({ key, label, options }) => (
                    <View key={key}>
                      <Pressable accessibilityRole="button" accessibilityState={{ expanded: editing === key }} onPress={() => setEditing(editing === key ? null : key)}>
                        <Text style={styles.resultLabel}>{label}{parsed.defaults.includes(key) ? ' · mặc định' : ''}</Text>
                        <Text style={styles.resultVal}>{options.find(o => o.id === parsed[key])?.label} · Đổi</Text>
                      </Pressable>
                      {editing === key && options.map(option => (
                        <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: option.id === parsed[key] }} style={styles.choice} onPress={() => {
                          setParsed({ ...parsed, [key]: option.id, defaults: parsed.defaults.filter(field => field !== key) });
                          setEditing(null);
                        }}>
                          <Text style={styles.resultVal}>{option.label}</Text>
                        </Pressable>
                      ))}
                    </View>
                  ))}

                </View>
              )}
            </ScrollView>

            {parsed && (
              <Pressable accessibilityRole="button"
                onPress={() => {
                  if (Platform.OS === 'ios') pendingJourney.current = parsed;
                  else applyFromAI(parsed);
                  close();
                }}
                style={styles.applyBtnWrap}
              >
                <LinearGradient
                  colors={moodById(parsed.goal).colors}
                  style={styles.applyBtnGradient}
                >
                  <Text style={styles.applyBtnText}>Tạo Music Journey</Text>
                </LinearGradient>
              </Pressable>
            )}
            {/* Input row */}
            <View style={styles.inputRow}>
              <TextInput ref={inputRef} accessibilityLabel="Mô tả tâm trạng"
                value={input}
                onChangeText={text => { setInput(text); setParsed(null); setEditing(null); }}
                onSubmitEditing={() => preview(input)}
                placeholder="Hôm nay bạn cảm thấy thế nào?"
                placeholderTextColor={COLORS.faint}
                style={styles.input}
              />
              <Pressable accessibilityRole="button" disabled={!input.trim()} accessibilityLabel="Phân tích mô tả" onPress={() => preview(input)} style={styles.sendBtn}>
                <Icon name="send" size={14} color="#FFF" />
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  floatingBtn: {
    position: 'absolute',
    right: 26,
    bottom: 104,
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    zIndex: 35,
  },
  floatingGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlay: {
    flex: 1,
    alignItems: 'flex-end',
    justifyContent: 'center',
    padding: 16,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  popover: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '100%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    zIndex: 35,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 30,
  },
  popoverHeader: {
    paddingHorizontal: 16,
    paddingVertical: 4,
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
    minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center',
  },
  popoverBody: {
    padding: 16,
    gap: 8,
  },
  hintText: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 20,
  },
  resultList: {
    gap: 8,
  },
  choice: {
    padding: 8,
    backgroundColor: COLORS.surface2,
    borderRadius: 8,
  },
  resultLabel: {
    fontSize: 13,
    color: COLORS.faint,
  },
  resultVal: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
  },
  applyBtnWrap: {
    borderRadius: 11,
    overflow: 'hidden',
    marginHorizontal: 12,
    marginVertical: 2,
  },
  applyBtnGradient: {
    paddingVertical: 10,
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
    gap: 8,
  },
  input: {
    flex: 1,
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
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
