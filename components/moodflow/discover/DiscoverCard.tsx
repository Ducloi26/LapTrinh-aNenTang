import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { COLORS, moodById } from '@/constants/moodflow';
import { formatCount, normalizeMoodId } from '@/utils/matchScore';
import Icon from '@/components/moodflow/shared/Icon';

export interface DiscoverCardProps {
  id?: string;
  title: string;
  category: string;
  reason: string;
  moodFromId?: string | null;
  moodToId: string;
  listens: number;
  emotionMatch?: number | null;
  savesCount?: number;
  durationMin?: number;
  onPress?: () => void;
}

export default function DiscoverCard({
  title,
  category,
  reason,
  moodFromId,
  moodToId,
  listens,
  emotionMatch,
  onPress,
}: DiscoverCardProps) {
  const normTo = normalizeMoodId(moodToId);
  const normFrom = normalizeMoodId(moodFromId);

  const toMood = moodById(normTo);
  const fromMood = moodById(normFrom || normTo);

  const gradientColors: [string, string, ...string[]] = [
    fromMood.colors[0] ?? '#6366F1',
    toMood.colors[toMood.colors.length - 1] ?? '#22D3EE',
  ];

  const isHighMatch = emotionMatch != null && emotionMatch >= 85;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Mở lộ trình âm nhạc ${title}`}
    >
      {/* Cover Gradient with Emojis and Play Action */}
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.cardCover}
      >
        <View style={styles.coverHeader}>
          <View style={styles.moodBadge}>
            <Text style={styles.moodEmoji}>
              {fromMood.emoji} → {toMood.emoji}
            </Text>
          </View>

          <View style={styles.playIconCircle}>
            <Icon name="play" size={14} color="#FFFFFF" />
          </View>
        </View>

        <Text style={styles.coverTagline} numberOfLines={1}>
          {toMood.label}
        </Text>
      </LinearGradient>

      {/* Title & Category */}
      <Text style={styles.title} numberOfLines={2}>
        {title}
      </Text>
      <Text style={styles.category} numberOfLines={1}>
        {category}
      </Text>
      <Text style={styles.reason} numberOfLines={2}>
        {reason}
      </Text>

      {/* Stats Bar */}
      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statText}>
            🎧 {formatCount(listens)} lượt nghe
          </Text>
        </View>

        {emotionMatch != null && (
          <View
            style={[
              styles.matchBadge,
              isHighMatch ? styles.matchBadgeHigh : styles.matchBadgeNormal,
            ]}
          >
            <Text
              style={[
                styles.matchText,
                isHighMatch ? styles.matchTextHigh : styles.matchTextNormal,
              ]}
            >
              💫 {emotionMatch}% hợp bạn
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 260,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    padding: 14,
    marginRight: 14,
    justifyContent: 'space-between',
  },
  cardPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
    borderColor: COLORS.borderStrong,
  },
  cardCover: {
    width: '100%',
    height: 96,
    borderRadius: 12,
    padding: 10,
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  coverHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moodBadge: {
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  moodEmoji: {
    fontSize: 12,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  playIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverTagline: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  title: {
    fontWeight: '800',
    fontSize: 15,
    color: COLORS.text,
    marginBottom: 4,
    lineHeight: 20,
    minHeight: 40,
  },
  category: {
    fontSize: 11,
    color: COLORS.muted,
    marginBottom: 6,
    fontWeight: '500',
  },
  reason: {
    fontSize: 12,
    color: COLORS.faint,
    lineHeight: 17,
    marginBottom: 12,
    minHeight: 34,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '500',
  },
  matchBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  matchBadgeHigh: {
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
    borderColor: 'rgba(34, 211, 238, 0.4)',
  },
  matchBadgeNormal: {
    backgroundColor: 'rgba(236, 72, 153, 0.12)',
    borderColor: 'rgba(236, 72, 153, 0.3)',
  },
  matchText: {
    fontSize: 10,
    fontWeight: '700',
  },
  matchTextHigh: {
    color: '#67E8F9',
  },
  matchTextNormal: {
    color: '#F472B6',
  },
});
