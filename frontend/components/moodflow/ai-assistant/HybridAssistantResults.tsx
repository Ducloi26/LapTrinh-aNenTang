import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ACTIVITIES, COLORS, DURATIONS, MOODS, type Track } from '@/constants/moodflow';
import Icon from '@/components/moodflow/shared/Icon';
import {
  type AssistantAction, type AssistantFeedback, type HybridIntent, type HybridResponse,
} from '@/services/hybrid-ai';

interface HybridAssistantResultsProps {
  response: HybridResponse;
  busy: boolean;
  likedIds: readonly string[];
  feedback: Readonly<Record<string, AssistantFeedback>>;
  onPlayTrack: (track: Track) => void;
  onPlayTracks?: (tracks: Track[]) => void | Promise<void>;
  onQueueTracks?: (tracks: Track[]) => void | Promise<void>;
  onAction: (action: AssistantAction, trackId?: string) => void;
  onFavorite: (track: Track) => void;
  onFeedback: (track: Track, rating: AssistantFeedback) => void;
  onJourney?: (tracks: Track[], intent: HybridIntent) => void;
  onSavePlaylist: (tracks: Track[], title: string) => void;
  onJob: (job: () => void | Promise<void>, success?: string) => void;
}

function Choice({ label, disabled, selected, onPress }: {
  label: string; disabled?: boolean; selected?: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled, selected }} disabled={disabled}
      onPress={onPress} style={[styles.choice, selected && styles.selected, disabled && styles.disabled]}>
      <Text style={[styles.choiceText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

export default function HybridAssistantResults({
  response, busy, likedIds, feedback, onPlayTrack, onPlayTracks, onQueueTracks, onAction, onFavorite,
  onFeedback, onJourney, onSavePlaylist, onJob,
}: HybridAssistantResultsProps) {
  const [openTrack, setOpenTrack] = useState<string>();
  const [removed, setRemoved] = useState<Track[]>([]);
  const [editing, setEditing] = useState<'current_mood' | 'target_mood' | 'activity' | 'duration_minutes' | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [playlistName, setPlaylistName] = useState<string>();
  const [overrides, setOverrides] = useState<Partial<HybridIntent>>({});
  const durationText = overrides.duration_minutes === undefined ? undefined : String(overrides.duration_minutes ?? '');
  const intent = { ...response.intent, ...overrides };
  const visibleTracks = response.tracks.filter(track => !removed.some(item => item.id === track.id));
  const durationValid = intent.duration_minutes === null
    || (Number.isInteger(intent.duration_minutes) && intent.duration_minutes >= 5 && intent.duration_minutes <= 240);
  const hasTracks = visibleTracks.length > 0;

  const build = () => {
    if (!onJourney || !hasTracks || !durationValid) return;
    onJourney(visibleTracks, intent);
  };

  function updateField(key: 'current_mood' | 'target_mood' | 'activity' | 'duration_minutes', value: string | number | null) {
    setOverrides(previous => ({ ...previous, [key]: value }));
  }

  return (
    <View style={styles.results}>
      {response.canRelax && (
        <Choice label={response.relaxLabel || 'Mở rộng tìm kiếm'} disabled={busy} onPress={() => onAction('relax')} />
      )}

      {visibleTracks.map(track => {
        const id = track.id;
        return (
          <View key={id || track.audioUrl} style={styles.track}>
            <View style={styles.trackHeader}>
              <Pressable onPress={() => onPlayTrack(track)} accessibilityRole="button"
                accessibilityLabel={`Phát ${track.title}`} style={styles.playTrack}>
                <Icon name="play" size={15} color={COLORS.ok} />
                <View style={styles.trackInfo}>
                  <Text style={styles.trackTitle}>{track.title}</Text>
                  <Text style={styles.muted}>{[track.artist, track.duration].filter(Boolean).join(' · ')}</Text>
                </View>
              </Pressable>
              {!!id && <Pressable accessibilityRole="button" accessibilityLabel={`Tùy chọn cho ${track.title}`}
                accessibilityState={{ expanded: openTrack === id }} onPress={() => setOpenTrack(openTrack === id ? undefined : id)}
                style={styles.more}>
                <Icon name="more" size={17} color={COLORS.muted} />
              </Pressable>}
            </View>
            {!!track.reason && <Text style={styles.muted}>{track.reason}</Text>}
            {!!id && openTrack === id && (
              <View style={styles.actions}>
                {onQueueTracks && <Choice label="Thêm vào hàng đợi" disabled={busy}
                  onPress={() => onJob(() => onQueueTracks([track]), 'Đã thêm vào hàng đợi.')} />}
                <Choice label={likedIds.includes(id) ? 'Đã yêu thích' : 'Thêm vào yêu thích'}
                  selected={likedIds.includes(id)} disabled={busy || likedIds.includes(id)} onPress={() => onFavorite(track)} />
                <Choice label="Hợp gu" selected={feedback[id] === 'like'} disabled={busy}
                  onPress={() => onFeedback(track, 'like')} />
                <Choice label="Không hợp gu" disabled={busy} onPress={() => onFeedback(track, 'dislike')} />
                <Choice label="Thêm bài tương tự" disabled={busy} onPress={() => onAction('similar', id)} />
                <Choice label="Đổi bài này" disabled={busy} onPress={() => onAction('replace', id)} />
                {!!onJourney && <Choice label="Bỏ khỏi playlist" disabled={busy} onPress={() => {
                  setRemoved(current => [...current, track]);
                  setOpenTrack(undefined);
                }} />}
              </View>
            )}
          </View>
        );
      })}

      {!!removed.length && (
        <View style={styles.actions}>
          {removed.map(track => <Choice key={track.id} label={`Thêm lại ${track.title}`} disabled={busy}
            onPress={() => setRemoved(current => current.filter(item => item.id !== track.id))} />)}
        </View>
      )}

      {!!response.tracks.length && (
        <View style={styles.actions}>
          {!!onPlayTracks && <Choice label="Phát tất cả" disabled={busy || !hasTracks}
            onPress={() => onJob(() => onPlayTracks(visibleTracks))} />}
          {!!onQueueTracks && <Choice label="Xếp tất cả vào hàng đợi" disabled={busy || !hasTracks}
            onPress={() => onJob(() => onQueueTracks(visibleTracks), 'Đã thêm vào hàng đợi.')} />}
          <Choice label="Đổi bài khác" disabled={busy} onPress={() => onAction('replace')} />
          <Choice label="Gợi ý thêm 10 bài" disabled={busy} onPress={() => onAction('more')} />
          <Choice label="Lưu playlist" disabled={busy || !hasTracks} selected={playlistName !== undefined}
            onPress={() => setPlaylistName(playlistName === undefined ? 'Playlist MoodFlow' : undefined)} />
        </View>
      )}
      {hasTracks && playlistName !== undefined && (
        <View style={styles.actions}>
          <TextInput accessibilityLabel="Tên playlist" style={[styles.timeInput, styles.playlistInput]} editable={!busy}
            value={playlistName} onChangeText={setPlaylistName} maxLength={80} />
          <Choice label="Xác nhận lưu" disabled={busy || !playlistName.trim()}
            onPress={() => onSavePlaylist(visibleTracks, playlistName.trim())} />
        </View>
      )}

      {hasTracks && onJourney && (
        <>
          <Choice label={detailsOpen ? 'Ẩn tùy chỉnh hành trình' : 'Tùy chỉnh hành trình'} selected={detailsOpen}
            disabled={busy} onPress={() => setDetailsOpen(open => !open)} />
          {detailsOpen && ([
            { key: 'current_mood', label: 'Tâm trạng hiện tại', choices: MOODS },
            { key: 'target_mood', label: 'Tâm trạng mong muốn', choices: MOODS },
            { key: 'activity', label: 'Hoạt động', choices: ACTIVITIES },
            { key: 'duration_minutes', label: 'Thời lượng', choices: DURATIONS },
          ] as const).map(({ key, label, choices }) => {
            const chosen = intent[key];
            const value = key === 'duration_minutes' && chosen !== null ? `${chosen} phút`
              : choices.find(item => item.id === chosen)?.label ?? 'Chưa chọn';
            return (
              <View key={key} style={styles.field}>
                <Choice label={`${label} · ${value}`} selected={editing === key} disabled={busy}
                  onPress={() => setEditing(editing === key ? null : key)} />
                {editing === key && (
                  <View style={styles.actions}>
                    {choices.map(option => <Choice key={option.id} label={option.label} disabled={busy}
                      selected={option.id === chosen} onPress={() => { updateField(key, option.id); setEditing(null); }} />)}
                    {key === 'duration_minutes' && <TextInput accessibilityLabel="Nhập số phút tùy chỉnh"
                      placeholder="Số phút (5–240)" placeholderTextColor={COLORS.faint} editable={!busy}
                      value={durationText ?? (chosen === null ? '' : String(chosen))} keyboardType="number-pad" maxLength={3}
                      onChangeText={value => updateField(key, value.replace(/[^0-9]/g, '') ? Number(value.replace(/[^0-9]/g, '')) : null)}
                      style={styles.timeInput} />}
                  </View>
                )}
              </View>
            );
          })}
          {!durationValid && <Text accessibilityRole="alert" style={styles.muted}>Chọn thời lượng từ 5 đến 240 phút.</Text>}
          <View style={styles.actions}>
            <Choice label="Tạo Music Journey" disabled={busy || !durationValid} onPress={build} />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  results: { gap: 9 },
  muted: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  track: { gap: 6, padding: 9, backgroundColor: COLORS.surface2, borderRadius: 10 },
  trackHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  playTrack: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  trackInfo: { flex: 1, minWidth: 0 },
  trackTitle: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  more: { padding: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { paddingHorizontal: 9, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: COLORS.border },
  choiceText: { color: COLORS.text, fontSize: 12 },
  selected: { borderColor: COLORS.ok },
  selectedText: { color: COLORS.ok },
  disabled: { opacity: 0.55 },
  field: { gap: 5 },
  timeInput: { width: 135, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, padding: 7 },
  playlistInput: { flex: 1, minWidth: 120 },
});
