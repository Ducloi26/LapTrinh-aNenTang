import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator,
} from 'react-native';

import { COLORS } from '@/constants/moodflow';
import SectionTitle from '@/components/moodflow/shared/SectionTitle';
import DiscoverCard from '@/components/moodflow/discover/DiscoverCard';
import Icon from '@/components/moodflow/shared/Icon';
import {
  getDiscoverJourneys,
  type DiscoverJourney,
} from '@/services/discoverApi';
import {
  matchScore,
  normalizeActivity,
  normalizeMoodId,
  type UserPreferences,
} from '@/utils/matchScore';

const ACTIVITIES = [
  { label: 'Tất cả', value: '' },
  { label: 'Làm việc', value: 'deep_work' },
  { label: 'Thư giãn', value: 'meditation' },
  { label: 'Ngủ', value: 'sleep' },
  { label: 'Tập luyện', value: 'workout' },
];

const MOODS = [
  { label: 'Tất cả mood', value: '' },
  { label: 'Tập trung sâu', value: 'deep_focus' },
  { label: 'Thư giãn', value: 'calm_unwind' },
  { label: 'Năng lượng', value: 'energy_boost' },
  { label: 'Chữa lành', value: 'heartbreak_healing' },
  { label: 'Sáng tạo', value: 'creative_spark' },
  { label: 'Lắng đọng', value: 'melancholy_chill' },
  { label: 'Hân hoan', value: 'euphoric_bliss' },
  { label: 'Đêm dịu êm', value: 'night_serenade' },
];

const MOOD_LABELS: Record<string, string> = {
  deep_focus: 'Tập trung sâu',
  calm_unwind: 'Thư giãn',
  energy_boost: 'Năng lượng',
  heartbreak_healing: 'Chữa lành',
  creative_spark: 'Sáng tạo',
  melancholy_chill: 'Lắng đọng',
  euphoric_bliss: 'Hân hoan',
  night_serenade: 'Đêm dịu êm',
};

const ACTIVITY_LABELS: Record<string, string> = {
  deep_work: 'Làm việc',
  meditation: 'Thư giãn',
  sleep: 'Ngủ',
  workout: 'Tập luyện',
};

interface DiscoverPageProps {
  userPreferences?: UserPreferences;
  onSelectJourney?: (journey: DiscoverJourney) => void;
}

export default function DiscoverPage({
  userPreferences,
  onSelectJourney,
}: DiscoverPageProps) {
  const [searchText, setSearchText] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedActivity, setSelectedActivity] = useState('');
  const [selectedMood, setSelectedMood] = useState('');
  const [journeys, setJourneys] = useState<DiscoverJourney[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  // 10. Xử lý debounce 300ms cho ô tìm kiếm
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [searchText]);

  // 7. Lấy danh sách lộ trình từ Supabase (thông qua Backend hoặc trực tiếp)
  const fetchJourneys = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMessage('');

    try {
      const data = await getDiscoverJourneys({
        q: debouncedSearch,
        activity: selectedActivity,
        mood_to: selectedMood,
      }, signal);
      if (signal?.aborted) return;
      setJourneys(data);
    } catch (error) {
      if (signal?.aborted) return;
      setJourneys([]);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Không thể kết nối đến máy chủ để tải lộ trình.'
      );
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [debouncedSearch, selectedActivity, selectedMood]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchJourneys(controller.signal);
    return () => controller.abort();
  }, [fetchJourneys]);

  // Xóa toàn bộ bộ lọc & từ khóa tìm kiếm
  const handleResetFilters = () => {
    setSearchText('');
    setDebouncedSearch('');
    setSelectedActivity('');
    setSelectedMood('');
  };

  const isFilteringOrSearching = Boolean(
    debouncedSearch || selectedActivity || selectedMood
  );

  // Tính điểm tương thích matchScore cho từng lộ trình
  const scoredJourneys = useMemo(() => {
    return journeys.map((journey) => ({
      ...journey,
      match: matchScore(userPreferences, journey),
    }));
  }, [journeys, userPreferences]);

  // 8.3 & 8.1: Nhóm các lộ trình theo chủ đề cho từng hàng cuộn ngang
  // Section 1: "Dành cho bạn" - Sắp xếp theo điểm tương thích giảm dần
  const forYouJourneys = useMemo(() => {
    return [...scoredJourneys].sort(
      (a, b) => (b.match ?? -1) - (a.match ?? -1)
    );
  }, [scoredJourneys]);

  // Section 2: "Lộ trình thịnh hành" - Sắp xếp theo lượt nghe hoặc lượt lưu
  const trendingJourneys = useMemo(() => {
    return [...scoredJourneys].sort(
      (a, b) => b.play_count - a.play_count
    );
  }, [scoredJourneys]);

  // Section 3: "Làm việc & Tập trung"
  const workJourneys = useMemo(() => {
    return scoredJourneys.filter((j) => {
      const act = normalizeActivity(j.activity);
      const mood = normalizeMoodId(j.mood_to);
      return act === 'work' || mood === 'focus';
    });
  }, [scoredJourneys]);

  // Section 4: "Thư giãn & Giấc ngủ"
  const relaxJourneys = useMemo(() => {
    return scoredJourneys.filter((j) => {
      const act = normalizeActivity(j.activity);
      const mood = normalizeMoodId(j.mood_to);
      return act === 'relax' || act === 'sleep' || mood === 'calm';
    });
  }, [scoredJourneys]);

  // Section 5: "Năng lượng & Thể thao"
  const energyJourneys = useMemo(() => {
    return scoredJourneys.filter((j) => {
      const act = normalizeActivity(j.activity);
      const mood = normalizeMoodId(j.mood_to);
      return act === 'workout' || mood === 'energetic';
    });
  }, [scoredJourneys]);

  // Helper render thẻ DiscoverCard
  const renderCard = (
    journey: DiscoverJourney & { match?: number | null }
  ) => {
    const activityLabel =
      ACTIVITY_LABELS[journey.activity ?? ''] ??
      journey.activity ??
      'Âm nhạc';

    const moodId = journey.mood_to ?? 'calm_unwind';
    const moodLabel = MOOD_LABELS[moodId] ?? moodId;
    const trackCount = journey.journey_tracks?.length ?? 0;

    return (
      <DiscoverCard
        key={journey.id}
        id={journey.id}
        title={journey.title}
        category={`${activityLabel} · ${moodLabel}`}
        reason={
          `${journey.duration_min ?? 0} phút · ` +
          `${trackCount > 0 ? `${trackCount} bài hát` : 'Tuyển chọn'} · ` +
          `${journey.saves_count ?? 0} lượt lưu`
        }
        moodFromId={journey.mood_from}
        moodToId={moodId}
        listens={journey.play_count ?? 0}
        emotionMatch={journey.match ?? null}
        onPress={() => {
          if (onSelectJourney) {
            onSelectJourney(journey);
          }
        }}
      />
    );
  };

  return (
    <View style={styles.container}>
      <SectionTitle
        title="Khám phá"
        subtitle="Khám phá những lộ trình âm nhạc thịnh hành và tối ưu hóa cảm xúc của bạn."
      />

      {/* 8.2: Ô tìm kiếm ở đầu trang có nút xóa từ khóa */}
      <View style={styles.searchContainer}>
        <View style={styles.searchIconBox}>
          <Icon name="compass" size={18} color={COLORS.muted} />
        </View>

        <TextInput
          style={styles.searchInput}
          placeholder="Tìm lộ trình, bài hát hoặc nghệ sĩ..."
          placeholderTextColor={COLORS.faint}
          value={searchText}
          onChangeText={setSearchText}
          autoCapitalize="none"
          returnKeyType="search"
        />

        {searchText.length > 0 && (
          <Pressable
            style={styles.clearBtn}
            onPress={() => setSearchText('')}
            accessibilityLabel="Xóa từ khóa tìm kiếm"
          >
            <Icon name="x" size={16} color={COLORS.muted} />
          </Pressable>
        )}
      </View>

      {/* 8.2: Chip lọc Hoạt động (Tất cả, Làm việc, Thư giãn, Ngủ, Tập luyện) */}
      <Text style={styles.filterTitle}>Hoạt động</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipList}
      >
        {ACTIVITIES.map((item) => (
          <Pressable
            key={item.value || 'all-activities'}
            style={[
              styles.chip,
              selectedActivity === item.value && styles.chipActive,
            ]}
            onPress={() =>
              setSelectedActivity((prev) =>
                prev === item.value ? '' : item.value
              )
            }
          >
            <Text
              style={[
                styles.chipText,
                selectedActivity === item.value && styles.chipTextActive,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* 8.2: Chip lọc Theo Mood đích */}
      <Text style={styles.filterTitle}>Theo Mood</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipList}
      >
        {MOODS.map((item) => (
          <Pressable
            key={item.value || 'all-moods'}
            style={[
              styles.chip,
              selectedMood === item.value && styles.chipActive,
            ]}
            onPress={() =>
              setSelectedMood((prev) =>
                prev === item.value ? '' : item.value
              )
            }
          >
            <Text
              style={[
                styles.chipText,
                selectedMood === item.value && styles.chipTextActive,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Loading state */}
      {loading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator color={COLORS.ok} size="large" />
          <Text style={styles.stateText}>Đang tải lộ trình từ Supabase...</Text>
        </View>
      ) : errorMessage ? (
        /* Error state */
        <View style={styles.stateBox}>
          <Icon name="alert-triangle" size={32} color={COLORS.danger} />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Text style={styles.stateText}>
            Vui lòng kiểm tra kết nối mạng hoặc thử lại.
          </Text>
          <Pressable
            style={styles.retryBtn}
            onPress={() => void fetchJourneys()}
          >
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : scoredJourneys.length === 0 ? (
        /* 8.2: Empty state - Không tìm thấy kết quả */
        <View style={styles.emptyBox}>
          <Icon name="music" size={40} color={COLORS.faint} />
          <Text style={styles.emptyTitle}>
            Không tìm thấy, thử từ khóa khác.
          </Text>
          <Text style={styles.emptySub}>
            Không có lộ trình nào khớp với bộ lọc hoặc từ khóa bạn vừa nhập.
          </Text>
          <Pressable style={styles.resetFilterBtn} onPress={handleResetFilters}>
            <Text style={styles.resetFilterBtnText}>Xóa tất cả bộ lọc</Text>
          </Pressable>
        </View>
      ) : isFilteringOrSearching ? (
        /* Khi người dùng đang tìm kiếm hoặc lọc: Hiển thị danh sách kết quả */
        <View style={styles.resultsContainer}>
          <View style={styles.resultsHeader}>
            <Text style={styles.sectionTitle}>
              Kết quả tìm kiếm ({scoredJourneys.length} lộ trình)
            </Text>
            <Pressable onPress={handleResetFilters}>
              <Text style={styles.clearFilterText}>Xóa bộ lọc</Text>
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.journeyList}
          >
            {scoredJourneys.map(renderCard)}
          </ScrollView>
        </View>
      ) : (
        /* 8.1: Hiển thị các nhóm lộ trình theo từng hàng cuộn ngang */
        <View style={styles.sectionsWrapper}>
          {/* Section 1: Dành cho bạn */}
          {forYouJourneys.length > 0 && (
            <View style={styles.sectionRow}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>✨ Dành cho bạn</Text>
                <Text style={styles.sectionSub}>
                  Phù hợp nhất với tâm trạng và gu âm nhạc của bạn
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.journeyList}
              >
                {forYouJourneys.map(renderCard)}
              </ScrollView>
            </View>
          )}

          {/* Section 2: Lộ trình thịnh hành */}
          {trendingJourneys.length > 0 && (
            <View style={styles.sectionRow}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>🔥 Lộ trình thịnh hành</Text>
                <Text style={styles.sectionSub}>
                  Xếp theo lượt nghe và lượt lưu thực tế
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.journeyList}
              >
                {trendingJourneys.map(renderCard)}
              </ScrollView>
            </View>
          )}

          {/* Section 3: Làm việc & Tập trung */}
          {workJourneys.length > 0 && (
            <View style={styles.sectionRow}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>💻 Làm việc & Tập trung</Text>
                <Text style={styles.sectionSub}>
                  Tăng năng suất và tập trung tư duy cao độ
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.journeyList}
              >
                {workJourneys.map(renderCard)}
              </ScrollView>
            </View>
          )}

          {/* Section 4: Thư giãn & Giấc ngủ */}
          {relaxJourneys.length > 0 && (
            <View style={styles.sectionRow}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>🌿 Thư giãn & Giấc ngủ sâu</Text>
                <Text style={styles.sectionSub}>
                  Giải tỏa căng thẳng và đi vào giấc ngủ dễ dàng
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.journeyList}
              >
                {relaxJourneys.map(renderCard)}
              </ScrollView>
            </View>
          )}

          {/* Section 5: Năng lượng & Thể thao */}
          {energyJourneys.length > 0 && (
            <View style={styles.sectionRow}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionTitle}>⚡ Năng lượng & Tập luyện</Text>
                <Text style={styles.sectionSub}>
                  Bùng nổ năng lượng cho các buổi tập luyện
                </Text>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.journeyList}
              >
                {energyJourneys.map(renderCard)}
              </ScrollView>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 980,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 60,
  },
  searchContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    marginTop: 20,
    marginBottom: 16,
    paddingHorizontal: 12,
  },
  searchIconBox: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    height: 48,
    color: COLORS.text,
    fontSize: 14,
  },
  clearBtn: {
    padding: 8,
  },
  filterTitle: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  chipList: {
    paddingBottom: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    marginRight: 8,
  },
  chipActive: {
    backgroundColor: 'rgba(34, 211, 238, 0.15)',
    borderColor: COLORS.ok,
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 12,
  },
  chipTextActive: {
    color: COLORS.ok,
    fontWeight: '700',
  },
  sectionsWrapper: {
    marginTop: 8,
    gap: 28,
  },
  sectionRow: {
    marginBottom: 6,
  },
  sectionHeaderRow: {
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    color: COLORS.text,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  sectionSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  journeyList: {
    paddingBottom: 8,
    paddingTop: 4,
  },
  resultsContainer: {
    marginTop: 12,
  },
  resultsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  clearFilterText: {
    fontSize: 13,
    color: COLORS.ok,
    fontWeight: '600',
  },
  stateBox: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  stateText: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 10,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  retryBtnText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 50,
    paddingHorizontal: 20,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 8,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    maxWidth: 320,
    marginBottom: 12,
  },
  resetFilterBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  resetFilterBtnText: {
    color: COLORS.ok,
    fontSize: 13,
    fontWeight: '600',
  },
});
