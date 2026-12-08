import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ActivityId, ACTIVITIES, COLORS, MOODS, MoodId, Track } from '@/constants/moodflow';
import SectionTitle from '@/components/moodflow/shared/SectionTitle';
import DiscoverCard from '@/components/moodflow/discover/DiscoverCard';
import CatalogPlayback, { CatalogPlaybackSource } from './CatalogPlayback';
import Icon from '@/components/moodflow/shared/Icon';
import {
  calculateMatchScore,
  DiscoverJourney,
  formatCount,
  getPublicDiscoverJourneys,
} from '@/services/discover-service';
import { Journey } from '@/services/journey-generator';
import { classifyMusicGenre, describeMusicGenres, musicGenreGroups } from '@/services/music-genres';
import { CatalogEmbed, loadCatalogEmbeds } from '@/services/track-catalog';
import { parseYouTubeLink } from '@/services/youtube-link';
import { usePlayer } from '@/contexts/PlayerContext';

interface DiscoverPageProps {
  preferredMoodId?: MoodId;
  preferredActivityId?: ActivityId;
  onSelectJourney?: (journey: Journey) => void;
  libraryTracks: Track[];
  onPlayTrack: (track: Track) => void;
}

const catalogPageSize = 40;
const journeyCategories = [
  { title: 'Làm việc & Tập trung', activities: ['deep_work'], moods: ['deep_focus'] },
  { title: 'Thư giãn & Giấc ngủ', activities: ['meditation', 'sleep'], moods: ['calm_unwind', 'night_serenade'] },
  { title: 'Năng lượng & Thể thao', activities: ['workout'], moods: ['energy_boost'] },
];

function normalizeText(value: string): string {
  return value.toLocaleLowerCase('vi').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function normalizeCatalogSearch(value: string): string {
  return normalizeText(value).replace(/[^a-z0-9]+/g, ' ').trim();
}

export default function DiscoverPage({
  preferredMoodId,
  preferredActivityId,
  onSelectJourney,
  libraryTracks,
  onPlayTrack,
}: DiscoverPageProps) {
  const { pause } = usePlayer();
  const [journeys, setJourneys] = React.useState<DiscoverJourney[]>([]);
  const [genreId, setGenreId] = React.useState('all');
  const [catalogPage, setCatalogPage] = React.useState(0);
  const [catalogEmbeds, setCatalogEmbeds] = React.useState<CatalogEmbed[]>([]);
  const [catalogSearch, setCatalogSearch] = React.useState('');
  const [catalogError, setCatalogError] = React.useState('');
  const [catalogLoading, setCatalogLoading] = React.useState(true);
  const [catalogRetry, setCatalogRetry] = React.useState(0);
  const [catalogPlayback, setCatalogPlayback] = React.useState<CatalogPlaybackSource | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retry, setRetry] = React.useState(0);
  const [searchText, setSearchText] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [selectedActivity, setSelectedActivity] = React.useState<ActivityId | null>(null);
  const [selectedMood, setSelectedMood] = React.useState<MoodId | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setCatalogError('Kho nhạc tải quá lâu. Hãy thử tải lại.');
      setCatalogLoading(false);
    }, 15000);
    setCatalogLoading(true);
    setCatalogError('');
    void loadCatalogEmbeds(controller.signal).then(embeds => {
      if (!controller.signal.aborted) setCatalogEmbeds(embeds);
    }).catch(error => {
      if (!controller.signal.aborted) setCatalogError(error.message);
    }).finally(() => {
      clearTimeout(timeout);
      if (!controller.signal.aborted) setCatalogLoading(false);
    });
    return () => { clearTimeout(timeout); controller.abort(); };
  }, [catalogRetry]);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchText.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getPublicDiscoverJourneys(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setJourneys(result);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setJourneys([]);
          setError(failure instanceof Error ? failure.message : 'Không tải được dữ liệu khám phá.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [retry]);

  const filteredJourneys = React.useMemo(() => {
    const query = normalizeText(debouncedSearch);
    return journeys.filter((journey) => {
      if (selectedActivity && journey.activity !== selectedActivity) return false;
      if (selectedMood && journey.moodFrom !== selectedMood && journey.moodTo !== selectedMood) return false;
      if (!query) return true;

      const searchableText = normalizeText([
        journey.title,
        ...journey.tracks.flatMap((track) => [track.title, track.artist]),
      ].join(' '));
      return searchableText.includes(query);
    }).sort((left, right) =>
      calculateMatchScore(right, preferredMoodId, preferredActivityId)
      - calculateMatchScore(left, preferredMoodId, preferredActivityId),
    );
  }, [
    debouncedSearch,
    journeys,
    preferredActivityId,
    preferredMoodId,
    selectedActivity,
    selectedMood,
  ]);

  const hasFilters = !!debouncedSearch || !!selectedActivity || !!selectedMood;
  const journeySections = React.useMemo(() => {
    if (hasFilters) return [{ title: '', items: filteredJourneys }];

    const recommendations = filteredJourneys.filter(journey =>
      calculateMatchScore(journey, preferredMoodId, preferredActivityId) > 0).slice(0, 3);
    const suggestedIds = new Set(recommendations.map(journey => journey.id));
    const categories = journeyCategories.map(category => ({ ...category, items: [] as DiscoverJourney[] }));
    const other: DiscoverJourney[] = [];
    for (const journey of filteredJourneys) {
      if (suggestedIds.has(journey.id)) continue;
      const category = categories.find(item => item.activities.includes(journey.activity))
        ?? categories.find(item => item.moods.includes(journey.moodTo));
      (category?.items ?? other).push(journey);
    }
    return [{ title: 'Dành cho bạn', items: recommendations }, ...categories,
      { title: 'Hành trình khác', items: other }].filter(section => section.items.length > 0);
  }, [filteredJourneys, hasFilters, preferredActivityId, preferredMoodId]);
  const currentGenre = musicGenreGroups.find(group => group.id === genreId);
  const catalog = React.useMemo(() => {
    const audioIds = new Set(libraryTracks.map(track => track.id));
    const embeds = catalogEmbeds.filter(track => !audioIds.has(track.id));
    return [...embeds, ...libraryTracks].map(track => ({
      track, groups: classifyMusicGenre(track.genre), searchable: normalizeCatalogSearch(`${track.title} ${track.artist}`),
    }));
  }, [catalogEmbeds, libraryTracks]);
  const catalogTerm = normalizeCatalogSearch(catalogSearch);
  const filteredTracks = catalog.filter(({ groups, searchable }) =>
    (genreId === 'all' || groups.includes(genreId)) && searchable.includes(catalogTerm));
  const pageCount = Math.max(1, Math.ceil(filteredTracks.length / catalogPageSize));
  const page = Math.min(catalogPage, pageCount - 1);
  const pageTracks = filteredTracks.slice(page * catalogPageSize, (page + 1) * catalogPageSize);
  const chooseGenre = (id: string) => {
    setGenreId(id);
    setCatalogPage(0);
  };
  const openOriginal = (url: string) => {
    void Linking.openURL(url).catch(() => setCatalogError('Không mở được bản gốc của bài hát.'));
  };
  const playCatalogTrack = (track: Track | CatalogEmbed) => {
    if ('provider' in track) {
      const source = track.provider === 'youtube'
        ? parseYouTubeLink(`https://www.youtube.com/watch?v=${track.sourceId}`)
        : {
          watchUrl: `https://open.spotify.com/track/${track.sourceId}`,
          embedUrl: `https://open.spotify.com/embed/track/${track.sourceId}`,
        };
      if (!source) return;
      pause();
      if (Platform.OS === 'web') {
        setCatalogPlayback({ ...source, provider: track.provider });
      } else {
        openOriginal(source.watchUrl);
      }
      return;
    }
    setCatalogPlayback(null);
    onPlayTrack(track);
  };

  return (
    <View style={styles.container}>
      <SectionTitle
        title="Khám phá"
        subtitle="Nghe nhạc theo thể loại và khám phá hành trình công khai."
      />

      <Text accessibilityRole="header" style={styles.catalogTitle}>Kho nhạc</Text>
      <View style={styles.genreFilters}>
        <Text style={styles.genreTitle}>Nhóm nhạc</Text>
        <View style={styles.wrapChips}>
          <FilterChip label="Tất cả nhóm" selected={genreId === 'all'} onPress={() => chooseGenre('all')} />
          {musicGenreGroups.map(group => <FilterChip key={group.id} label={group.label}
            selected={genreId === group.id} onPress={() => chooseGenre(group.id)} />)}
        </View>
        {currentGenre && <Text style={styles.stateText}>({currentGenre.description})</Text>}
      </View>
      <View style={styles.catalog}>
        <View style={styles.searchBox}>
          <Icon name="search" size={18} color={COLORS.muted} />
          <TextInput accessibilityLabel="Tìm bài trong kho nhạc" placeholder="Tìm bài hát hoặc ca sĩ"
            placeholderTextColor={COLORS.faint} style={styles.searchInput} value={catalogSearch}
            onChangeText={text => { setCatalogSearch(text); setCatalogPage(0); }} />
          {!!catalogSearch && <Pressable accessibilityRole="button" accessibilityLabel="Xóa tìm bài trong kho nhạc"
            onPress={() => { setCatalogSearch(''); setCatalogPage(0); }}>
            <Icon name="close" size={17} color={COLORS.muted} />
          </Pressable>}
        </View>
        {catalogPlayback && <CatalogPlayback source={catalogPlayback} onClose={() => setCatalogPlayback(null)} onOpen={openOriginal} />}
        {!!catalogError && <View style={styles.wrapChips}>
          <Text accessibilityRole="alert" style={styles.errorText}>{catalogError}</Text>
          <Pressable accessibilityRole="button" onPress={() => setCatalogRetry(retry => retry + 1)}>
            <Text style={styles.genreTitle}>Tải lại kho nhạc</Text>
          </Pressable>
        </View>}
        <Text accessibilityLiveRegion="polite" style={styles.genreTitle}>
          {catalogLoading ? 'Đang tải kho nhạc…' : `${filteredTracks.length} bài trong kho nhạc`}
        </Text>
        {!catalogLoading && filteredTracks.length === 0 && <Text style={styles.stateText}>Không tìm thấy bài phù hợp.</Text>}
        {pageCount > 1 && <View style={styles.catalogPaging}>
          <Text style={styles.stateText}>Trang {page + 1} / {pageCount}</Text>
          <View style={[styles.wrapChips, styles.pageButtons]}>
            {[
              { label: 'Trang đầu', to: 0 },
              { label: 'Trang trước', to: Math.max(0, page - 1) },
              { label: 'Trang sau', to: Math.min(pageCount - 1, page + 1) },
              { label: 'Trang cuối', to: pageCount - 1 },
            ].map(({ label, to }) => (
              <Pressable key={label} accessibilityRole="button" disabled={to === page}
                accessibilityState={{ disabled: to === page }} onPress={() => setCatalogPage(to)}
                style={[styles.chip, to === page && styles.catalogPageDisabled]}>
                <Text style={styles.chipText}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>}
        {pageTracks.map(({ track, groups }) => {
          const sourceUrl = 'sourceUrl' in track ? track.sourceUrl : undefined;
          return (
            <View key={track.id || ('audioUrl' in track ? track.audioUrl : track.title)} style={styles.catalogTrack}>
              <Pressable style={styles.catalogPlay} accessibilityRole="button"
                accessibilityLabel={`Phát ${track.title}`} onPress={() => playCatalogTrack(track)}>
                <Icon name="play" size={16} color={COLORS.ok} />
                <View style={styles.catalogTrackInfo}>
                  <Text style={styles.genreTitle}>{track.title}</Text>
                  <Text style={styles.catalogDetail}>{track.artist} · {describeMusicGenres(groups) || track.genre}</Text>
                </View>
              </Pressable>
              {sourceUrl && <Pressable accessibilityRole="link" onPress={() => openOriginal(sourceUrl)}>
                <Text style={styles.catalogSource}>Nguồn bản ghi</Text>
              </Pressable>}
            </View>
          );
        })}
      </View>
      <View style={styles.searchBox}>
        <Icon name="search" size={18} color={COLORS.muted} />
        <TextInput
          accessibilityLabel="Tìm hành trình, bài hát hoặc nghệ sĩ"
          value={searchText}
          onChangeText={setSearchText}
          placeholder="Tìm lộ trình, bài hát, nghệ sĩ..."
          placeholderTextColor={COLORS.faint}
          returnKeyType="search"
          style={styles.searchInput}
        />
        {!!searchText && (
          <Pressable onPress={() => setSearchText('')} accessibilityLabel="Xóa tìm kiếm">
            <Icon name="close" size={17} color={COLORS.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.filterGroup}>
        <Text style={styles.filterLabel}>Hoạt động</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label="Tất cả" selected={!selectedActivity} onPress={() => setSelectedActivity(null)} />
          {ACTIVITIES.map((activity) => (
            <FilterChip
              key={activity.id}
              label={activity.label}
              selected={selectedActivity === activity.id}
              onPress={() => setSelectedActivity(selectedActivity === activity.id ? null : activity.id)}
            />
          ))}
        </ScrollView>
      </View>

      <View style={styles.filterGroup}>
        <Text style={styles.filterLabel}>Tâm trạng</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <FilterChip label="Tất cả" selected={!selectedMood} onPress={() => setSelectedMood(null)} />
          {MOODS.map((mood) => (
            <FilterChip
              key={mood.id}
              label={`${mood.emoji} ${mood.label}`}
              selected={selectedMood === mood.id}
              onPress={() => setSelectedMood(selectedMood === mood.id ? null : mood.id)}
            />
          ))}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator size="small" color="#22D3EE" />
          <Text style={styles.stateText}>Đang tải hành trình...</Text>
        </View>
      ) : error ? (
        <View style={styles.stateBox}>
          <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
          <Pressable onPress={() => setRetry((value) => value + 1)} style={styles.retryButton}>
            <Text style={styles.retryText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : filteredJourneys.length === 0 ? (
        <View style={styles.stateBox}>
          <Icon name="compass" size={30} color={COLORS.faint} />
          <Text style={styles.emptyTitle}>
            {hasFilters ? 'Không tìm thấy hành trình phù hợp' : 'Chưa có hành trình công khai'}
          </Text>
          <Text style={styles.stateText}>
            {hasFilters
              ? 'Thử từ khóa khác hoặc thay đổi bộ lọc của bạn.'
              : 'Các hành trình được chia sẻ công khai sẽ xuất hiện tại đây.'}
          </Text>
        </View>
      ) : (
        <>
          <Text style={styles.resultCount}>{filteredJourneys.length} hành trình</Text>
          {journeySections.map(({ title, items }) => (
            <View key={title || 'results'} style={styles.journeySection}>
              {!!title && <Text accessibilityRole="header" style={styles.journeyHeading}>{title}</Text>}
              <View style={styles.cardGrid}>
                {items.map((journey) => (
                  <DiscoverCard
                    key={journey.id}
                    title={journey.title}
                    creator={journey.creator}
                    moodFrom={journey.moodFrom}
                    moodTo={journey.moodTo}
                    activityLabel={journey.activityLabel}
                    durationMinutes={journey.durationMinutes}
                    listenCount={formatCount(journey.listenCount)}
                    matchScore={calculateMatchScore(journey, preferredMoodId, preferredActivityId)}
                    cover={journey.journey.stages.flatMap((stage) => stage.tracks)[0]?.cover}
                    onPress={() => onSelectJourney?.(journey.journey)}
                  />
                ))}
              </View>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    maxWidth: 980,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 60,
  },
  searchBox: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    backgroundColor: COLORS.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  searchInput: {
    flex: 1,
    color: COLORS.text,
    fontSize: 14,
    paddingVertical: 11,
  },
  filterGroup: {
    marginBottom: 14,
  },
  filterLabel: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  chipRow: {
    gap: 8,
    paddingRight: 4,
  },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  genreFilters: { gap: 10, marginVertical: 16 },
  catalogTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  genreTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  catalog: { gap: 10, padding: 16, marginBottom: 24, borderRadius: 14, backgroundColor: COLORS.surface2 },
  catalogTrack: { paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12 },
  catalogPlay: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  catalogTrackInfo: { flex: 1, gap: 3 },
  catalogDetail: { color: COLORS.muted, fontSize: 13 },
  catalogSource: { color: COLORS.ok, fontSize: 12 },
  catalogPaging: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  pageButtons: { minWidth: 0, maxWidth: '100%', flexShrink: 1 },
  catalogPageDisabled: { opacity: 0.45 },
  chip: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  chipSelected: {
    borderColor: '#22D3EE',
    backgroundColor: 'rgba(34, 211, 238, 0.12)',
  },
  chipText: {
    color: COLORS.muted,
    fontSize: 12,
  },
  chipTextSelected: {
    color: COLORS.text,
    fontWeight: '700',
  },
  stateBox: {
    minHeight: 170,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    marginTop: 10,
  },
  stateText: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
  },
  errorText: {
    color: COLORS.danger,
    textAlign: 'center',
  },
  retryButton: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    backgroundColor: COLORS.surface2,
    borderRadius: 10,
  },
  retryText: {
    color: COLORS.ok,
    fontWeight: '700',
  },
  emptyTitle: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  resultCount: {
    color: COLORS.faint,
    fontSize: 12,
    marginVertical: 10,
  },
  journeySection: { gap: 10, marginBottom: 20 },
  journeyHeading: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  cardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
});
