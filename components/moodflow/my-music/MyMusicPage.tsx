import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Pressable,
  Alert,
  Switch,
  Modal,
  TextInput,
} from 'react-native';

import { COLORS, Track, moodById } from '@/constants/moodflow';
import SectionTitle from '@/components/moodflow/shared/SectionTitle';
import GhostButton from '@/components/moodflow/shared/GhostButton';
import MusicCard from '@/components/moodflow/journey/MusicCard';
import Icon from '@/components/moodflow/shared/Icon';
import {
  getMyJourneys,
  renameJourney,
  deleteJourney,
  toggleJourneyPublic,
  getFavorites,
  removeFavorite,
  getHistory,
  clearHistory,
  getMyMusicStats,
  type SavedJourneyItem,
  type FavoriteItem,
  type HistoryItem,
  type MyMusicStats,
  type DatabaseTrack,
} from '@/services/myMusicApi';
import { normalizeMoodId } from '@/utils/matchScore';

type TabId = 'liked' | 'journeys' | 'history' | 'saved' | 'playlists';

interface MyMusicPageProps {
  onPlayTrack?: (track: Track) => void;
  onSelectJourney?: (journey: SavedJourneyItem) => void;
  accessToken: string;
}

const TABS: { id: TabId; label: string }[] = [
  { id: 'liked', label: 'Bài hát yêu thích' },
  { id: 'journeys', label: 'Hành trình đã lưu' },
  { id: 'history', label: 'Lịch sử nghe' },
  { id: 'saved', label: 'Đã lưu khác' },
  { id: 'playlists', label: 'Playlist của tôi' },
];

function getArtistName(artist?: DatabaseTrack['artist']) {
  if (Array.isArray(artist)) return artist[0]?.name ?? 'Nghệ sĩ MoodFlow';
  return artist?.name ?? 'Nghệ sĩ MoodFlow';
}

function toTrack(row: DatabaseTrack): Track {
  const durationSec = row.duration_sec ?? 0;
  const minutes = Math.floor(durationSec / 60);
  const seconds = String(durationSec % 60).padStart(2, '0');

  return {
    title: row.title,
    artist: getArtistName(row.artist),
    genre: row.genre ?? 'Chưa rõ thể loại',
    energy: 50,
    duration: `${minutes}:${seconds}`,
    cover: row.cover_url ?? '',
  };
}

// 9.3: Nhóm lịch sử nghe theo Hôm nay, Hôm qua, Tuần này
function groupHistoryByDate(items: HistoryItem[]) {
  const now = new Date();
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const daysSinceMonday = (now.getDay() + 6) % 7;
  const startOfWeek = startOfToday - daysSinceMonday * 24 * 60 * 60 * 1000;

  const todayList: HistoryItem[] = [];
  const yesterdayList: HistoryItem[] = [];
  const weekList: HistoryItem[] = [];
  const olderList: HistoryItem[] = [];

  for (const item of items) {
    const time = new Date(item.played_at).getTime();
    if (time >= startOfToday) {
      todayList.push(item);
    } else if (time >= startOfYesterday) {
      yesterdayList.push(item);
    } else if (time >= startOfWeek) {
      weekList.push(item);
    } else {
      olderList.push(item);
    }
  }

  const groups: { title: string; items: HistoryItem[] }[] = [];
  if (todayList.length > 0) groups.push({ title: 'Hôm nay', items: todayList });
  if (yesterdayList.length > 0)
    groups.push({ title: 'Hôm qua', items: yesterdayList });
  if (weekList.length > 0) groups.push({ title: 'Tuần này', items: weekList });
  if (olderList.length > 0) groups.push({ title: 'Trước đó', items: olderList });

  return groups;
}

export default function MyMusicPage({
  onPlayTrack,
  onSelectJourney,
  accessToken,
}: MyMusicPageProps) {
  const [tab, setTab] = useState<TabId>('liked');
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [journeys, setJourneys] = useState<SavedJourneyItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [stats, setStats] = useState<MyMusicStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // State cho Modal đổi tên hành trình (Hỗ trợ tốt Web, iOS, Android)
  const [editingJourney, setEditingJourney] = useState<SavedJourneyItem | null>(
    null
  );
  const [editTitleText, setEditTitleText] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [favoriteData, journeyData, historyData, statsData] =
        await Promise.all([
          getFavorites(accessToken),
          getMyJourneys(accessToken),
          getHistory(accessToken),
          getMyMusicStats(accessToken),
        ]);

      setFavorites(favoriteData ?? []);
      setJourneys(journeyData ?? []);
      setHistory(historyData ?? []);
      setStats(statsData ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tải dữ liệu Thư viện âm nhạc.'
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Cập nhật lại chỉ số thống kê
  const refreshStats = async () => {
    try {
      const statsData = await getMyMusicStats(accessToken);
      setStats(statsData);
    } catch (error) {
      Alert.alert(
        'Không thể cập nhật thống kê',
        error instanceof Error ? error.message : 'Vui lòng thử lại.'
      );
    }
  };

  // 9.2: Bỏ yêu thích bài hát
  async function handleRemoveFavorite(trackId: string) {
    try {
      await removeFavorite(trackId, accessToken);
      setFavorites((current) =>
        current.filter((item) => item.track?.id !== trackId)
      );
      await refreshStats();
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Không thể bỏ thích bài hát.'
      );
    }
  }

  // 9.2: Phát tất cả hoặc phát ngẫu nhiên
  function playFavorites(shuffle = false) {
    const tracks = favorites
      .map((item) => item.track)
      .filter((track): track is DatabaseTrack => track !== null);

    if (!tracks.length) {
      Alert.alert('Thông báo', 'Bạn chưa có bài hát yêu thích.');
      return;
    }

    const playlist = [...tracks];
    if (shuffle) {
      playlist.sort(() => Math.random() - 0.5);
    }

    if (onPlayTrack) {
      onPlayTrack(toTrack(playlist[0]));
    } else {
      Alert.alert('Thông báo', 'Chức năng phát nhạc chưa được gắn.');
    }
  }

  // 9.1: Xóa hành trình đã lưu
  async function handleDeleteJourney(journey: SavedJourneyItem) {
    Alert.alert(
      'Xóa hành trình',
      `Bạn có chắc chắn muốn xóa "${journey.title}" khỏi thư viện?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteJourney(journey.id, accessToken);
              setJourneys((prev) => prev.filter((j) => j.id !== journey.id));
              Alert.alert('Thành công', 'Đã xóa hành trình.');
            } catch (err) {
              Alert.alert(
                'Lỗi',
                err instanceof Error
                  ? err.message
                  : 'Không thể xóa hành trình.'
              );
            }
          },
        },
      ]
    );
  }

  // 9.1: Đổi tên hành trình
  async function handleSaveRename() {
    if (!editingJourney || !editTitleText.trim()) return;

    try {
      const updated = await renameJourney(
        editingJourney.id,
        editTitleText.trim(),
        accessToken
      );
      setJourneys((prev) =>
        prev.map((j) =>
          j.id === editingJourney.id
            ? { ...j, title: updated.title ?? editTitleText.trim() }
            : j
        )
      );
      setEditingJourney(null);
      setEditTitleText('');
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error ? err.message : 'Không thể đổi tên hành trình.'
      );
    }
  }

  // 9.1: Bật / Tắt công tắc chia sẻ lên cộng đồng
  async function handleTogglePublic(item: SavedJourneyItem) {
    const nextState = !item.is_public;
    try {
      await toggleJourneyPublic(item.id, nextState, accessToken);
      setJourneys((prev) =>
        prev.map((j) => (j.id === item.id ? { ...j, is_public: nextState } : j))
      );
    } catch (err) {
      Alert.alert(
        'Lỗi',
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật quyền chia sẻ.'
      );
    }
  }

  // 9.3: Xóa toàn bộ lịch sử nghe của đúng người dùng
  async function handleClearHistory() {
    Alert.alert(
      'Xóa lịch sử nghe?',
      'Bạn có chắc chắn muốn xóa toàn bộ lịch sử nghe không? Thao tác này không thể hoàn tác.',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa tất cả',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearHistory(accessToken);
              setHistory([]);
              await refreshStats();
              Alert.alert('Thành công', 'Đã xóa toàn bộ lịch sử nghe.');
            } catch (err) {
              Alert.alert(
                'Lỗi',
                err instanceof Error
                  ? err.message
                  : 'Không thể xóa lịch sử nghe.'
              );
            }
          },
        },
      ]
    );
  }

  // 9.4: 4 ô thống kê trên đầu trang
  const statItems = useMemo(
    () => [
      {
        icon: 'clock',
        label: 'Tổng thời gian nghe',
        value: `${Number(stats?.total_hours ?? 0).toFixed(1)} giờ`,
      },
      {
        icon: 'music',
        label: 'Thể loại yêu thích',
        value: stats?.favorite_genre ?? 'Chưa có dữ liệu',
      },
      {
        icon: 'disc',
        label: 'Nghệ sĩ nghe nhiều nhất',
        value: stats?.top_artist ?? 'Chưa có dữ liệu',
      },
      {
        icon: 'heart',
        label: 'Mood thường nghe nhất',
        value: stats?.top_mood
          ? moodById(normalizeMoodId(stats.top_mood)).label
          : 'Chưa có dữ liệu',
      },
    ],
    [stats]
  );

  const historyGroups = useMemo(() => groupHistoryByDate(history), [history]);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      <SectionTitle
        title="Nhạc của tôi"
        subtitle="Quản lý các hành trình cảm xúc, bài hát yêu thích và lịch sử trải nghiệm của bạn."
      />

      {/* 9.4: Thống kê đầu trang (4 ô thống kê) */}
      <View style={styles.statsRow}>
        {statItems.map((item) => (
          <View key={item.label} style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <Icon name={item.icon as any} size={16} color={COLORS.ok} />
              <Text style={styles.statLabel} numberOfLines={1}>
                {item.label}
              </Text>
            </View>
            <Text style={styles.statValue} numberOfLines={1}>
              {item.value}
            </Text>
          </View>
        ))}
      </View>

      {/* Danh sách các Tab */}
      <View style={styles.tabRow}>
        {TABS.map((item) => (
          <GhostButton
            key={item.id}
            active={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </GhostButton>
        ))}
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.ok} />
          <Text style={styles.loadingText}>Đang tải dữ liệu thư viện...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerBox}>
          <Icon name="alert-triangle" size={36} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retryBtn} onPress={loadData}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {/* TAB 1: BÀI HÁT YÊU THÍCH (9.2) */}
          {tab === 'liked' && (
            <View style={styles.tabSection}>
              {favorites.length > 0 && (
                <View style={styles.actionBar}>
                  <Pressable
                    style={styles.actionButton}
                    onPress={() => playFavorites(false)}
                  >
                    <Icon name="play" size={14} color="#FFF" />
                    <Text style={styles.actionBtnText}>Phát tất cả</Text>
                  </Pressable>

                  <Pressable
                    style={styles.actionButtonSecondary}
                    onPress={() => playFavorites(true)}
                  >
                    <Icon name="shuffle" size={14} color={COLORS.text} />
                    <Text style={styles.actionBtnTextSecondary}>
                      Phát ngẫu nhiên
                    </Text>
                  </Pressable>
                </View>
              )}

              {favorites.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Icon name="heart" size={44} color={COLORS.faint} />
                  <Text style={styles.emptyTitle}>
                    Bạn chưa có bài hát yêu thích
                  </Text>
                  <Text style={styles.emptySub}>
                    Hãy khám phá các lộ trình và nhấn biểu tượng trái tim để lưu lại
                    những bài hát yêu thích của bạn tại đây.
                  </Text>
                </View>
              ) : (
                <View style={styles.trackList}>
                  {favorites.map((item) => {
                    if (!item.track) return null;
                    const track = toTrack(item.track);

                    return (
                      <View key={item.track.id} style={styles.favoriteRow}>
                        <View style={{ flex: 1 }}>
                          <MusicCard
                            track={track}
                            onPlay={() => onPlayTrack?.(track)}
                            liked={true}
                            onToggleLike={() =>
                              handleRemoveFavorite(item.track!.id)
                            }
                          />
                        </View>
                        <Pressable
                          style={styles.unfavoriteBtn}
                          onPress={() => handleRemoveFavorite(item.track!.id)}
                          accessibilityLabel="Bỏ thích bài hát"
                        >
                          <Text style={styles.unfavoriteText}>Bỏ thích</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* TAB 2: HÀNH TRÌNH ĐÃ LƯU (9.1) */}
          {tab === 'journeys' && (
            <View style={styles.tabSection}>
              {journeys.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Icon name="sparkles" size={44} color={COLORS.faint} />
                  <Text style={styles.emptyTitle}>
                    Bạn chưa có hành trình nào
                  </Text>
                  <Text style={styles.emptySub}>
                    Tạo lộ trình âm nhạc cá nhân hóa trên Trang chủ để lưu lại và
                    trải nghiệm bất kỳ lúc nào.
                  </Text>
                </View>
              ) : (
                <View style={styles.journeyGrid}>
                  {journeys.map((item) => {
                    const normFrom = normalizeMoodId(item.mood_from);
                    const normTo = normalizeMoodId(item.mood_to);
                    const fromMood = moodById(normFrom || 'calm');
                    const toMood = moodById(normTo || 'focus');

                    const createdDate = item.created_at
                      ? new Date(item.created_at).toLocaleDateString('vi-VN')
                      : 'Gần đây';

                    return (
                      <View key={item.id} style={styles.journeyCard}>
                        {/* Header mood badge */}
                        <View style={styles.journeyHeader}>
                          <View style={styles.moodFlowPill}>
                            <Text style={styles.moodFlowText}>
                              {fromMood.emoji} {fromMood.label} → {toMood.emoji}{' '}
                              {toMood.label}
                            </Text>
                          </View>

                          <Pressable
                            style={styles.playJourneyBtn}
                            onPress={() => onSelectJourney?.(item)}
                            accessibilityLabel={`Phát hành trình ${item.title}`}
                          >
                            <Icon name="play" size={13} color="#FFF" />
                            <Text style={styles.playJourneyText}>Mở lại</Text>
                          </Pressable>
                        </View>

                        {/* Title & Metadata */}
                        <Text style={styles.journeyTitle}>{item.title}</Text>

                        <View style={styles.journeyMetaRow}>
                          <Text style={styles.journeyMetaText}>
                            ⏱️ {item.duration_min ?? 0} phút
                          </Text>
                          <Text style={styles.journeyMetaDot}>•</Text>
                          <Text style={styles.journeyMetaText}>
                            📅 Ngày tạo: {createdDate}
                          </Text>
                        </View>

                        {/* 9.1: Công tắc chia sẻ cộng đồng */}
                        <View style={styles.shareRow}>
                          <View style={styles.shareLabelWrap}>
                            <Icon
                              name={item.is_public ? 'users' : 'lock'}
                              size={14}
                              color={item.is_public ? COLORS.ok : COLORS.faint}
                            />
                            <Text
                              style={[
                                styles.shareLabelText,
                                item.is_public && styles.shareLabelActive,
                              ]}
                            >
                              {item.is_public
                                ? 'Chia sẻ lên cộng đồng (Công khai)'
                                : 'Chỉ mình tôi (Riêng tư)'}
                            </Text>
                          </View>

                          <Switch
                            value={item.is_public}
                            onValueChange={() => handleTogglePublic(item)}
                            trackColor={{
                              false: COLORS.surface,
                              true: 'rgba(103, 232, 249, 0.4)',
                            }}
                            thumbColor={item.is_public ? COLORS.ok : '#8890A8'}
                          />
                        </View>

                        {/* Action buttons (Đổi tên, Xóa) */}
                        <View style={styles.journeyActionsRow}>
                          <Pressable
                            style={styles.btnSmall}
                            onPress={() => {
                              setEditingJourney(item);
                              setEditTitleText(item.title);
                            }}
                          >
                            <Icon name="edit" size={12} color={COLORS.muted} />
                            <Text style={styles.btnSmallText}>Đổi tên</Text>
                          </Pressable>

                          <Pressable
                            style={[styles.btnSmall, styles.btnDelete]}
                            onPress={() => handleDeleteJourney(item)}
                          >
                            <Icon name="trash" size={12} color={COLORS.danger} />
                            <Text
                              style={[
                                styles.btnSmallText,
                                { color: COLORS.danger },
                              ]}
                            >
                              Xóa
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* TAB 3: LỊCH SỬ NGHE GẦN ĐÂY (9.3) */}
          {tab === 'history' && (
            <View style={styles.tabSection}>
              {history.length > 0 && (
                <View style={styles.historyTopRow}>
                  <Text style={styles.historyCountText}>
                    Tổng cộng {history.length} bài hát gần nhất
                  </Text>
                  <Pressable
                    style={styles.clearHistoryBtn}
                    onPress={handleClearHistory}
                  >
                    <Icon name="trash" size={13} color={COLORS.danger} />
                    <Text style={styles.clearHistoryBtnText}>Xóa lịch sử</Text>
                  </Pressable>
                </View>
              )}

              {history.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Icon name="clock" size={44} color={COLORS.faint} />
                  <Text style={styles.emptyTitle}>Chưa có lịch sử nghe</Text>
                  <Text style={styles.emptySub}>
                    Các bài hát và hành trình bạn trải nghiệm sẽ tự động được ghi
                    nhận tại đây.
                  </Text>
                </View>
              ) : (
                <View style={styles.historyGroupContainer}>
                  {historyGroups.map((group) => (
                    <View key={group.title} style={styles.historyGroupSection}>
                      <View style={styles.historyGroupHeader}>
                        <Text style={styles.historyGroupTitle}>
                          {group.title}
                        </Text>
                        <Text style={styles.historyGroupBadge}>
                          {group.items.length} bài
                        </Text>
                      </View>

                      {group.items.map((item) => {
                        const playTime = new Date(item.played_at);
                        const timeStr = playTime.toLocaleTimeString('vi-VN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        const artistName = item.track
                          ? getArtistName(item.track.artist)
                          : 'Chưa rõ nghệ sĩ';

                        const durationStr = `${Math.floor(
                          item.listened_sec / 60
                        )}p ${item.listened_sec % 60}s`;

                        return (
                          <View key={item.id} style={styles.historyItemRow}>
                            <View style={styles.historyTrackInfo}>
                              <Text
                                style={styles.historyTrackTitle}
                                numberOfLines={1}
                              >
                                {item.track?.title ??
                                  'Bài hát không còn khả dụng'}
                              </Text>
                              <Text
                                style={styles.historyTrackMeta}
                                numberOfLines={1}
                              >
                                {artistName} • {item.track?.genre ?? 'Âm nhạc'}
                              </Text>
                            </View>

                            <View style={styles.historyMetaRight}>
                              <Text style={styles.historyTimeText}>{timeStr}</Text>
                              <Text style={styles.historyDurationText}>
                                Đã nghe: {durationStr}
                              </Text>
                            </View>

                            {item.track && onPlayTrack && (
                              <Pressable
                                style={styles.historyPlayBtn}
                                onPress={() => onPlayTrack(toTrack(item.track!))}
                                accessibilityLabel="Phát lại"
                              >
                                <Icon name="play" size={12} color="#FFF" />
                              </Pressable>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}

          {/* TAB 4: ĐÃ LƯU KHÁC */}
          {tab === 'saved' && (
            <View style={styles.emptyBox}>
              <Icon name="bookmark" size={40} color={COLORS.faint} />
              <Text style={styles.emptyTitle}>Danh sách lưu tạm thời</Text>
              <Text style={styles.emptySub}>
                Tất cả bài hát đã thích và lộ trình cá nhân của bạn hiện được quản lý
                chính tại hai tab &quot;Bài hát yêu thích&quot; và &quot;Hành trình đã lưu&quot;.
              </Text>
            </View>
          )}

          {/* TAB 5: PLAYLIST CỦA TÔI */}
          {tab === 'playlists' && (
            <View style={styles.emptyBox}>
              <Icon name="music" size={40} color={COLORS.faint} />
              <Text style={styles.emptyTitle}>Playlist cá nhân</Text>
              <Text style={styles.emptySub}>
                Tính năng tạo playlist tùy chỉnh theo danh sách phát đang được nâng
                cấp để đồng bộ mượt mà với Music DNA.
              </Text>
            </View>
          )}
        </>
      )}

      {/* 9.1: Modal Đổi tên hành trình (Cross-platform) */}
      <Modal
        visible={Boolean(editingJourney)}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingJourney(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Đổi tên hành trình</Text>
            <Text style={styles.modalSub}>
              Nhập tên mới cho hành trình âm nhạc của bạn:
            </Text>

            <TextInput
              style={styles.modalInput}
              value={editTitleText}
              onChangeText={setEditTitleText}
              placeholder="Nhập tên mới..."
              placeholderTextColor={COLORS.faint}
              autoFocus
            />

            <View style={styles.modalActionRow}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setEditingJourney(null)}
              >
                <Text style={styles.modalCancelText}>Hủy</Text>
              </Pressable>
              <Pressable
                style={styles.modalSaveBtn}
                onPress={handleSaveRename}
              >
                <Text style={styles.modalSaveText}>Lưu thay đổi</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  container: {
    maxWidth: 920,
    alignSelf: 'center',
    width: '100%',
    paddingBottom: 80,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 24,
    marginTop: 16,
  },
  statCard: {
    flex: 1,
    minWidth: 160,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    padding: 14,
  },
  statIconWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 12,
    color: COLORS.faint,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: '800',
  },
  tabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 22,
  },
  tabSection: {
    gap: 16,
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6366F1',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  actionButtonSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actionBtnTextSecondary: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
  },
  trackList: {
    gap: 8,
  },
  favoriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  unfavoriteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.3)',
    backgroundColor: 'rgba(251, 113, 133, 0.08)',
  },
  unfavoriteText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '600',
  },
  journeyGrid: {
    gap: 14,
  },
  journeyCard: {
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  journeyHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  moodFlowPill: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  moodFlowText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  playJourneyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#6366F1',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  playJourneyText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  journeyTitle: {
    fontSize: 16,
    color: COLORS.text,
    fontWeight: '800',
  },
  journeyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  journeyMetaText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  journeyMetaDot: {
    color: COLORS.faint,
    fontSize: 12,
  },
  shareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  shareLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  shareLabelText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  shareLabelActive: {
    color: COLORS.ok,
    fontWeight: '700',
  },
  journeyActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 6,
  },
  btnSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  btnSmallText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
  },
  btnDelete: {
    borderColor: 'rgba(251, 113, 133, 0.3)',
    backgroundColor: 'rgba(251, 113, 133, 0.06)',
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  historyCountText: {
    fontSize: 12,
    color: COLORS.muted,
  },
  clearHistoryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(251, 113, 133, 0.3)',
    backgroundColor: 'rgba(251, 113, 133, 0.08)',
  },
  clearHistoryBtnText: {
    color: COLORS.danger,
    fontSize: 12,
    fontWeight: '600',
  },
  historyGroupContainer: {
    gap: 20,
  },
  historyGroupSection: {
    gap: 8,
  },
  historyGroupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    paddingBottom: 6,
  },
  historyGroupTitle: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  historyGroupBadge: {
    fontSize: 11,
    color: COLORS.muted,
  },
  historyItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  historyTrackInfo: {
    flex: 1,
    minWidth: 0,
  },
  historyTrackTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 2,
  },
  historyTrackMeta: {
    fontSize: 11,
    color: COLORS.muted,
  },
  historyMetaRight: {
    alignItems: 'flex-end',
  },
  historyTimeText: {
    fontSize: 11,
    color: COLORS.text,
    fontWeight: '600',
  },
  historyDurationText: {
    fontSize: 10,
    color: COLORS.faint,
    marginTop: 2,
  },
  historyPlayBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontSize: 13,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: 14,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.surface2,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 8,
  },
  retryBtnText: {
    color: COLORS.text,
    fontSize: 13,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.text,
    marginTop: 6,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.muted,
    textAlign: 'center',
    lineHeight: 19,
    maxWidth: 380,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: COLORS.surface2,
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 14,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 13,
    color: COLORS.muted,
  },
  modalInput: {
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  modalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalCancelText: {
    color: COLORS.muted,
    fontSize: 13,
    fontWeight: '600',
  },
  modalSaveBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#6366F1',
  },
  modalSaveText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
