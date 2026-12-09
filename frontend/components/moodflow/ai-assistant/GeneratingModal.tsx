import React from 'react';
import { View, Text, StyleSheet, Modal, Animated } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Mood } from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';

interface GeneratingModalProps {
  assistantScan: boolean;
  stepIndex: number;
  currentMood: Mood;
}

const STEPS = [
  'Đang thấu hiểu rung cảm hiện tại...',
  'Đối chiếu với Music DNA của bạn (R&B + Lo-fi)...',
  'Tìm kiếm các tần số âm nhạc phù hợp...',
  'Sắp đặt cấu trúc hành trình 4 giai đoạn...',
  'Hành trình âm nhạc của bạn đã sẵn sàng!',
];

const ASSISTANT_STEPS = [
  'Đang đọc mô tả tâm trạng…',
  'Đang áp dụng lựa chọn của bạn…',
  'Đang chọn bài trong kho nhạc…',
  'Đang sắp xếp bốn giai đoạn…',
  'Hành trình đã sẵn sàng!',
];

function ScanWave({ color }: { color: string }) {
  const position = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    const scan = Animated.loop(Animated.timing(position, {
      toValue: 1, duration: 1100, useNativeDriver: true,
    }));
    scan.start();
    return () => scan.stop();
  }, [position]);
  return (
    <View style={styles.wave}>
      {Array.from({ length: 32 }, (_, i) => (
        <View key={i} style={{ width: 3, height: 8 + 36 * Math.abs(Math.sin(i * 1.7) * Math.sin(i / 9)), backgroundColor: color }} />
      ))}
      <Animated.View style={[styles.beam, { transform: [{ translateX: position.interpolate({
        inputRange: [0, 1], outputRange: [0, 218],
      }) }] }]} />
    </View>
  );
}

export default function GeneratingModal({
  assistantScan,
  stepIndex,
  currentMood,
}: GeneratingModalProps) {
  return (
    <Modal visible={true} transparent={true} animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          {assistantScan ? <ScanWave color={currentMood.colors[0]} /> : <LinearGradient
            colors={currentMood.colors}
            style={styles.circleIcon}
          >
            <Icon name="sparkles" size={32} color="#0A0D16" />
          </LinearGradient>}

          <Text style={styles.title}>Đang kiến tạo Music Journey</Text>
          <Text style={styles.stepText}>{(assistantScan ? ASSISTANT_STEPS : STEPS)[stepIndex]}</Text>

          <View style={styles.dotsRow}>
            {STEPS.map((_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  i === stepIndex && styles.dotActive,
                  {
                    backgroundColor:
                      i <= stepIndex ? '#67E8F9' : 'rgba(255,255,255,0.15)',
                  },
                ]}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wave: { width: 220, height: 58, overflow: 'hidden', flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', marginBottom: 24 },
  beam: { position: 'absolute', left: 0, height: 58, width: 2, backgroundColor: '#A5F3FC' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 10, 18, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    alignItems: 'center',
    maxWidth: 420,
    width: '100%',
  },
  circleIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: '500',
    color: '#FFF',
    marginBottom: 12,
  },
  stepText: {
    color: '#67E8F9',
    fontSize: 14.5,
    fontWeight: '700',
    minHeight: 24,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 24,
  },
  dot: {
    height: 7,
    width: 7,
    borderRadius: 999,
  },
  dotActive: {
    width: 22,
  },
});
