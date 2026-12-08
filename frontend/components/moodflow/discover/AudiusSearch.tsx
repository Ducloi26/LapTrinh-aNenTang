import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { ACTIVITIES, COLORS, MOODS } from '@/constants/moodflow';
import { usePlayer } from '@/contexts/PlayerContext';
import { AudiusTrack, audiusToTrack, getAudiusGenreGroupTracks, searchAudius } from '@/services/audius-search-service';
import { describeMusicGenres } from '@/services/music-genres';

export default function AudiusSearch({ genreId }: { genreId: string }) {
  const { localPreview, playTrack, nowPlaying, error: playbackError } = usePlayer();
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [songs, setSongs] = useState<AudiusTrack[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [total, setTotal] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [moodId, setMoodId] = useState<string | null>(null);
  const [activityId, setActivityId] = useState<string | null>(null);
  const pending = useRef<AbortController | null>(null);

  const loadSongs = useCallback(async (requested: string, offset = 0) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError('');
    if (!offset) {
      setSongs([]);
      setNext(null);
      setTotal(undefined);
    }
    try {
      const result = requested
        ? await searchAudius(requested, offset, genreId, controller.signal)
        : await getAudiusGenreGroupTracks(genreId, offset, controller.signal);
      if (controller.signal.aborted) return;
      setSongs(previous => offset ? [...previous, ...result.data.filter(item => !previous.some(p => p.sourceId === item.sourceId))] : result.data);
      setNext(result.nextOffset);
      setTotal(result.total);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : 'Không tìm được nhạc.');
    } finally {
      if (pending.current === controller) setBusy(false);
    }
  }, [genreId]);

  useEffect(() => {
    void loadSongs(term);
    return () => { pending.current?.abort(); pending.current = null; };
  }, [loadSongs, term]);

  const search = () => {
    const requested = query.trim();
    if (requested === term) void loadSongs(term);
    else setTerm(requested);
  };

  return <View style={styles.panel}>
    <Text style={styles.title}>Nghe nhạc Audius</Text>
    <Text style={styles.hint}>{localPreview
      ? 'Nghe thử các bản công khai trên Audius.'
      : 'Khi phát, bài được thêm vào thư viện để lưu lịch sử và cập nhật Music DNA.'}</Text>
    {!localPreview && <>
    <Text style={styles.title}>Tâm trạng khi nghe (tùy chọn)</Text>
    <View style={styles.row}>
      {[{ id: null, label: 'Không chọn' }, ...MOODS].map(mood => (
        <Pressable key={mood.id ?? 'none'} accessibilityRole="button"
          accessibilityState={{ selected: moodId === mood.id }}
          onPress={() => setMoodId(mood.id)} style={[styles.choice, moodId === mood.id && styles.choiceActive]}>
          <Text style={styles.hint}>{mood.label}</Text>
        </Pressable>
      ))}
    </View>
    <Text style={styles.title}>Hoạt động khi nghe (tùy chọn)</Text>
    <View style={styles.row}>
      {[{ id: null, label: 'Không chọn' }, ...ACTIVITIES].map(activity => (
        <Pressable key={activity.id ?? 'none'} accessibilityRole="button"
          accessibilityState={{ selected: activityId === activity.id }}
          onPress={() => setActivityId(activity.id)} style={[styles.choice, activityId === activity.id && styles.choiceActive]}>
          <Text style={styles.hint}>{activity.label}</Text>
        </Pressable>
      ))}
    </View>
    <Text style={styles.hint}>Lựa chọn áp dụng khi bấm Phát và được giữ cho hàng đợi đó. Không chọn thì để trống.</Text>
    </>}
    <View style={styles.row}>
      <TextInput value={query} onChangeText={setQuery} editable={!busy} maxLength={200}
        accessibilityLabel="Tìm nhạc Audius" placeholder="Tên bài, nghệ sĩ hoặc piano, ambient..."
        placeholderTextColor={COLORS.faint} style={styles.input} onSubmitEditing={search} />
      <Pressable disabled={busy} onPress={search} style={styles.button} accessibilityRole="button"><Text>Tìm nhạc</Text></Pressable>
    </View>
    {busy && <ActivityIndicator color={COLORS.ok} />}
    {!!error && <>
      <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
      <Pressable accessibilityRole="button" onPress={() => void loadSongs(term, next ?? 0)}><Text style={styles.link}>Tải lại bài hát</Text></Pressable>
    </>}
    {!busy && !error && songs.length === 0 && <Text style={styles.hint}>Chưa tìm thấy bài có nhãn phù hợp trên Audius.</Text>}
    {total !== undefined && songs.length > 0 && <Text style={styles.hint}>{songs.length} / {total} bài</Text>}
    {songs.map(song => <View key={song.sourceId} style={styles.song}>
      {!!song.cover && <Image source={{uri: song.cover}} style={styles.cover} />}
      <View style={styles.info}>
        <Text style={styles.title}>{song.title}</Text>
        <Text style={styles.hint}>{song.artist} · {describeMusicGenres(song.genreGroupIds ?? []) || song.genre} · {audiusToTrack(song).duration}</Text>
        <View style={styles.row}>
          <Pressable accessibilityRole="button" onPress={() => {
            const queue = songs.map(s => ({ track: audiusToTrack(s), stageInfo: null,
              historyContext: { moodId, activityId } }));
            playTrack(audiusToTrack(song), null, queue, songs.findIndex(s => s.sourceId === song.sourceId));
          }}><Text style={styles.link}>{nowPlaying?.audioUrl === song.audioUrl ? 'Đang chọn' : '▶ Phát'}</Text></Pressable>
          {!!song.shareUrl && <Text style={styles.link} onPress={() => void Linking.openURL(song.shareUrl)}>Audius ↗</Text>}
          {!!song.licenseUrl && <Text style={styles.link} onPress={() => void Linking.openURL(song.licenseUrl)}>Giấy phép ↗</Text>}
        </View>
      </View>
    </View>)}
    {songs.some(song => song.audioUrl === nowPlaying?.audioUrl) && playbackError && <Text style={styles.error}>{playbackError}</Text>}
    {next !== null && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void loadSongs(term, next)}><Text style={styles.link}>Xem thêm kết quả</Text></Pressable>}
  </View>;
}
const styles = StyleSheet.create({
  panel: { gap: 14, padding: 18, marginBottom: 28, backgroundColor: COLORS.surface2, borderRadius: 14 },
  title: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  hint: { color: COLORS.muted, fontSize: 13 }, error: { color: COLORS.danger },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  input: { flex: 1, minWidth: 160, color: COLORS.text, borderColor: COLORS.borderStrong, borderWidth: 1, padding: 12, borderRadius: 8 },
  button: { backgroundColor: COLORS.ok, padding: 12, borderRadius: 8 },
  song: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  info: { flex: 1, gap: 8 }, cover: { width: 64, height: 64, borderRadius: 8 },
  link: { color: COLORS.ok, paddingVertical: 6 },
  choice: { borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 16, paddingVertical: 6, paddingHorizontal: 10 },
  choiceActive: { borderColor: COLORS.ok, backgroundColor: 'rgba(103,232,249,0.12)' },
});
