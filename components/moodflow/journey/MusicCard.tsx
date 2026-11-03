import React, { useState } from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { COLORS, Track } from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';

interface MusicCardProps {
  track: Track;
  onPlay: () => void;
  liked?: boolean;
  onToggleLike?: () => void;
}

export default function MusicCard({
  track,
  onPlay,
  liked: controlledLiked,
  onToggleLike,
}: MusicCardProps) {
  const [internalLiked, setInternalLiked] = useState(false);
  const isLiked = controlledLiked !== undefined ? controlledLiked : internalLiked;

  const handleLikePress = () => {
    if (onToggleLike) {
      onToggleLike();
    } else {
      setInternalLiked(!internalLiked);
    }
  };

  return (
    <View style={styles.card}>
      {/* Cover Art */}
      <View style={styles.coverWrap}>
        {track.cover ? (
          <Image source={{ uri: track.cover }} style={styles.coverImg} />
        ) : (
          <Icon name="music" size={19} color={COLORS.faint} />
        )}
      </View>

      {/* Track Info & Actions */}
      <View style={styles.infoWrap}>
        <View style={styles.topRow}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.title} numberOfLines={1}>
              {track.title}
            </Text>
            <Text style={styles.meta} numberOfLines={1}>
              {track.artist} · {track.genre} · {track.duration}
            </Text>
          </View>

          <View style={styles.actionRow}>
            <Pressable onPress={onPlay} style={styles.actionBtn}>
              <Icon name="play" size={12} color="#FFF" />
            </Pressable>
            <Pressable
              onPress={handleLikePress}
              style={styles.actionBtnTransparent}
              accessibilityLabel={isLiked ? 'Bỏ thích bài hát' : 'Thích bài hát'}
            >
              <Icon
                name="heart"
                size={14}
                color={isLiked ? '#F472B6' : COLORS.faint}
              />
            </Pressable>
            <Pressable style={styles.actionBtnTransparent}>
              <Icon name="plus" size={14} color={COLORS.faint} />
            </Pressable>
          </View>
        </View>

        {/* Reason */}
        {track.reason ? (
          <Text style={styles.reasonText}>&quot;{track.reason}&quot;</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    gap: 14,
    marginBottom: 8,
  },
  coverWrap: {
    width: 52,
    height: 52,
    borderRadius: 11,
    overflow: 'hidden',
    backgroundColor: '#2A3155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverImg: {
    width: '100%',
    height: '100%',
  },
  infoWrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  meta: {
    fontSize: 12,
    color: COLORS.muted,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnTransparent: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonText: {
    fontSize: 11,
    color: COLORS.faint,
    marginTop: 6,
    fontStyle: 'italic',
  },
});
