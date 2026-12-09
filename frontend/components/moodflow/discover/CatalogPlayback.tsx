import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '@/constants/moodflow';

export type CatalogPlaybackSource = {
  provider: 'youtube' | 'spotify';
  embedUrl: string;
  watchUrl: string;
};

export default function CatalogPlayback({ source, onClose, onOpen }: {
  source: CatalogPlaybackSource;
  onClose: () => void;
  onOpen: (url: string) => void;
}) {
  const playerRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    playerRef.current?.scrollIntoView({ block: 'nearest' });
  }, [source.embedUrl]);
  useEffect(() => {
    const handleVisibility = () => { if (document.hidden) onClose(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [onClose]);

  return (
    <View style={styles.player}>
      <iframe
        ref={playerRef}
        key={source.embedUrl}
        src={source.embedUrl}
        title="Trình phát kho nhạc"
        referrerPolicy="strict-origin-when-cross-origin"
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        style={{
          display: 'block', width: '100%', border: 0,
          ...(source.provider === 'spotify' ? { height: 152 } : { minHeight: 200, aspectRatio: '16 / 9' }),
        }}
      />
      {source.provider === 'spotify' && (
        <Text style={styles.hint}>Nếu chỉ phát bản nghe thử, mở bản gốc để nghe đầy đủ.</Text>
      )}
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={() => onOpen(source.watchUrl)}>
          <Text style={styles.link}>Mở bản gốc ↗</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose}>
          <Text style={styles.link}>Đóng trình phát</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  player: { gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  link: { color: COLORS.ok, paddingVertical: 6 },
  hint: { color: COLORS.muted, fontSize: 13 },
});
