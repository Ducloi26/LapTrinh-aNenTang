import Icon from "@/components/moodflow/shared/Icon";
import {
  ACTIVITIES,
  COLORS,
  isActivityId,
  isDurationMinutes,
  isMoodId,
  Mood,
  moodById,
} from "@/constants/moodflow";
import {
  AIParsedResult,
  parsePrompt
} from "@/services/ai-prompt-parser";
import { fmtMin } from "@/services/journey-generator";
import { LinearGradient } from "expo-linear-gradient";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";

interface AIAssistantModalProps {
  open: boolean;
  ready: boolean;
  setOpen: (o: boolean) => void;
  applyFromAI: (parsed: AIParsedResult) => void;
  currentMood: Mood;
}

export default function AIAssistantModal({
  open,
  ready,
  setOpen,
  applyFromAI,
  currentMood,
}: AIAssistantModalProps) {
  const { height } = useWindowDimensions();
  const [input, setInput] = useState("");
  const [parsed, setParsed] = useState<AIParsedResult | null>(null);
  const [error, setError] = useState("");

  const handleSend = () => {
    if (!input.trim()) return;
    setError("");
    try {
      setParsed(parsePrompt(input));
    } catch {
      setParsed(null);
      setError("Không thể xử lý lựa chọn. Vui lòng thử lại.");
    }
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
          <LinearGradient
            colors={currentMood.colors}
            style={styles.floatingGradient}
          >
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
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="Đóng trợ lý AI"
          style={styles.closeBtn}
        >
          <Icon name="close" size={16} color={COLORS.faint} />
        </Pressable>
      </View>

      {/* Body */}
      <ScrollView
        style={styles.popoverBody}
        contentContainerStyle={styles.bodyContent}
        keyboardShouldPersistTaps="handled"
      >
        {!parsed ? (
          <Text style={styles.hintText}>
            Mô tả trạng thái của bạn, MoodFlow AI sẽ tự động gợi ý một Music
            Journey phù hợp.
          </Text>
        ) : (
          <View style={styles.resultList}>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Mood hiện tại</Text>
              <Text style={styles.resultVal}>
                {moodById(parsed.mood).emoji} {moodById(parsed.mood).label}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Hoạt động</Text>
              <Text style={styles.resultVal}>
                {ACTIVITIES.find((a) => a.id === parsed.activity)?.label}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Mục tiêu</Text>
              <Text style={styles.resultVal}>
                {moodById(parsed.goal).emoji} {moodById(parsed.goal).label}
              </Text>
            </View>
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Thời lượng</Text>
              <Text style={styles.resultVal}>{fmtMin(parsed.duration)}</Text>
            </View>

            <Pressable
              onPress={() => {
                if (
                  !isMoodId(parsed.mood) ||
                  !isMoodId(parsed.goal) ||
                  !isActivityId(parsed.activity) ||
                  !isDurationMinutes(parsed.duration)
                ) {
                  setError("Lựa chọn không hợp lệ. Vui lòng thử lại.");
                  return;
                }
                applyFromAI(parsed);
                setOpen(false);
                setParsed(null);
                setInput("");
                setError("");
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
        {error ? (
          <Text accessibilityRole="alert" style={{ color: COLORS.danger }}>
            {error}
          </Text>
        ) : null}
      </ScrollView>

      {/* Input row */}
      <View style={styles.inputRow}>
        <TextInput
          accessibilityLabel="Mô tả cho trợ lý AI"
          value={input}
          maxLength={1000}
          onChangeText={setInput}
          onSubmitEditing={handleSend}
          placeholder="Mình đang mệt, cần tập trung để học…"
          placeholderTextColor={COLORS.faint}
          style={styles.input}
        />
        <Pressable
          onPress={handleSend}
          accessibilityRole="button"
          accessibilityLabel="Gửi mô tả cho AI"
          style={styles.sendBtn}
        >
          <Icon name="send" size={14} color="#FFF" />
        </Pressable>
      </View>
    </View>
  );

  return height < 440 ? (
    <Modal
      transparent
      animationType="fade"
      onRequestClose={() => setOpen(false)}
    >
      <View style={styles.modalBackdrop}>{panel}</View>
    </Modal>
  ) : (
    <View style={styles.overlay} pointerEvents="box-none">
      {panel}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    top: 8,
    right: 12,
    bottom: 10,
    left: 12,
    alignItems: "flex-end",
    justifyContent: "flex-end",
    zIndex: 30,
  },
  floatingBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: "hidden",
  },
  floatingGradient: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    backgroundColor: "rgba(7, 10, 18, 0.72)",
  },
  popover: {
    width: "100%",
    maxWidth: 340,
    maxHeight: "100%",
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 20,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 30,
  },
  popoverHeader: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  popoverTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  popoverTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: COLORS.text,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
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
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  resultLabel: {
    fontSize: 13,
    color: COLORS.faint,
  },
  resultVal: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: 13,
    color: COLORS.text,
    fontWeight: "600",
  },
  applyBtnWrap: {
    borderRadius: 11,
    overflow: "hidden",
    marginHorizontal: 12,
    marginVertical: 2,
  },
  applyBtnGradient: {
    paddingVertical: 10,
    alignItems: "center",
  },
  applyBtnText: {
    color: "#0A0D16",
    fontWeight: "800",
    fontSize: 13,
  },
  inputRow: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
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
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
});
