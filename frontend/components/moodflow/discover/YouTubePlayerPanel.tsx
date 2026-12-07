import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { COLORS } from '@/constants/moodflow';
import { usePlayer } from '@/contexts/PlayerContext';
import { parseYouTubeLink } from '@/services/youtube-link';
import { YouTubeItem, youtubeTrends } from './youtube-trends';

const isWeb = Platform.OS === 'web';
const artistVideos: { artist: string; songs: YouTubeItem[] }[] = [
  {
    artist: 'Long Nón Lá',
    songs: [
      { title: 'Hành Lang Cũ (Hạ Nhớ)', id: 'kyck8iUOTKU', genres: ['pop', 'ballad'] },
      { title: 'Ngày Mùa', id: 'COL16YVizX0', genres: ['pop'] },
      { title: 'Tâm Giao', id: 's-lY9BEAnUM', genres: ['pop', 'ballad'] },
    ],
  },
  {
    artist: 'Jack – J97',
    songs: [
      { title: 'Thiên Lý Ơi', id: 'OrDB4jpA1g8', genres: ['pop', 'ballad'] },
      { title: 'Hoa Hải Đường', id: 'Bhg-Gw953b0', genres: ['pop'] },
      { title: 'Ngôi Sao Cô Đơn', id: '4tYuIU7pLmI', genres: ['pop', 'ballad'] },
      { title: 'Hoa Trong Đá', id: 'FNbT75NoaAI', genres: ['pop', 'ballad'] },
    ],
  },
  {
    artist: 'Châu Khải Phong',
    songs: [
      { title: 'Ngắm Hoa Lệ Rơi', id: 'SItFPrgEITM', genres: ['ballad'] },
      { title: 'Thương Em', id: 'AeZtcb7ltwo', genres: ['ballad'] },
      { title: 'Không Trọn Vẹn Nữa', id: 'YkKif77JQWI', genres: ['ballad'] },
    ],
  },
  {
    artist: 'Đình Dũng',
    songs: [
      { title: 'Tình Anh', id: 'xDp3h2DyWzo', genres: ['ballad'] },
      { title: 'Đế Vương', id: 'qkPgUgkQE4Y', genres: ['pop', 'ballad'] },
    ],
  },
];
const vietnameseCollections: YouTubeItem[] = [
  { title: 'Nhạc trẻ · Sơn Tùng M-TP', id: 'vnXvYy_GIGI', genres: ['pop'] },
  { title: 'Ballad Việt · ACV', id: '4VyFMTYIz1Q', genres: ['ballad'] },
  { title: 'Bolero · Quang Lê', id: 'tTq8bImeKzw', genres: ['bolero'] },
  { title: 'Nhạc xưa · Thúy Anh Productions', id: 'y0ddp3rVofo' },
  { title: 'Rap Việt · HIEUTHUHAI', id: 'zBYUW6kDTAw', genres: ['rap', 'hip_hop'] },
  { title: 'Hòa tấu · Sáo trúc Hoàng Anh', id: 'dHqkDkxnmDw', genres: ['truyen_thong'] },
  { title: 'Khúc Hát Non Sông · VTV Âm Nhạc', id: '4M84fsEMDE4', genres: ['cach_mang'] },
];

const videoLink = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export function YouTubePlayback({ source, onClose, onOpen }: {
  source: NonNullable<ReturnType<typeof parseYouTubeLink>>;
  onClose: () => void;
  onOpen: (url: string) => void;
}) {
  const playerRef = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    playerRef.current?.scrollIntoView({ block: 'nearest' });
  }, [source.embedUrl]);
  useEffect(() => {
    if (!isWeb) return;
    const handleVisibility = () => { if (document.hidden) onClose(); };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [onClose]);

  if (!isWeb) return null;
  return <View style={styles.choices}>
    <iframe
      ref={playerRef}
      key={source.embedUrl}
      src={source.embedUrl}
      title="Trình phát YouTube"
      referrerPolicy="strict-origin-when-cross-origin"
      allow="autoplay; encrypted-media; fullscreen"
      allowFullScreen
      style={{ display: 'block', width: '100%', minHeight: 200, aspectRatio: '16 / 9', border: 0 }}
    />
    <View style={styles.form}>
      <Pressable accessibilityRole="button" onPress={() => onOpen(source.watchUrl)}>
        <Text style={styles.link}>Xem trên YouTube ↗</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onClose}>
        <Text style={styles.link}>Đóng trình phát</Text>
      </Pressable>
    </View>
  </View>;
}

export default function YouTubePlayerPanel({ genreId }: { genreId: string }) {
  const { pause } = usePlayer();
  const [input, setInput] = useState('');
  const [trendGroup, setTrendGroup] = useState(youtubeTrends[0]);
  const [selectedArtist, setSelectedArtist] = useState(artistVideos[0]);
  const [video, setVideo] = useState<ReturnType<typeof parseYouTubeLink>>(null);
  const [error, setError] = useState<string | null>(null);
  const matchesGenre = ({ genres }: YouTubeItem) => genreId === 'all' || genres?.includes(genreId);
  const availableTrends = youtubeTrends.filter(group => group.items.some(matchesGenre));
  const activeTrend = availableTrends.includes(trendGroup) ? trendGroup : availableTrends[0];
  const availableArtists = artistVideos.filter(artist => artist.songs.some(matchesGenre));
  const activeArtist = availableArtists.includes(selectedArtist) ? selectedArtist : availableArtists[0];
  const collections = vietnameseCollections.filter(matchesGenre);

  const openOnYouTube = (url: string) => {
    pause();
    void Linking.openURL(url).catch(() => setError('Không mở được liên kết YouTube.'));
  };

  const openLink = (link: string) => {
    const source = parseYouTubeLink(link);
    if (!source) {
      setError('Dán liên kết video hoặc playlist YouTube hợp lệ.');
      return;
    }
    setError(null);
    if (isWeb) {
      pause();
      setVideo(source);
    } else {
      openOnYouTube(source.watchUrl);
    }
  };

  const handleSubmit = () => openLink(input);

  return (
    <View style={styles.panel}>
      <View style={styles.form}>
        <TextInput
          accessibilityLabel="Liên kết video hoặc playlist YouTube"
          placeholder="Dán link video hoặc playlist YouTube"
          placeholderTextColor={COLORS.faint}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          maxLength={2000}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={handleSubmit}
          style={styles.input}
        />
        <Pressable accessibilityRole="button" onPress={handleSubmit} style={styles.submit}>
          <Text style={styles.submitText}>{isWeb ? 'Mở trình phát YouTube' : 'Mở YouTube'}</Text>
        </Pressable>
      </View>

      {activeTrend && <View style={styles.choices}>
        <Text style={styles.choiceLabel}>Nhạc thịnh hành</Text>
        <View style={styles.form}>
          {availableTrends.map(group => (
            <Pressable key={group.title} accessibilityRole="button"
              accessibilityState={{ selected: activeTrend === group }} onPress={() => setTrendGroup(group)}
              style={[styles.choice, activeTrend === group && styles.selectedChoice]}>
              <Text style={styles.choiceText}>{group.title}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.sourceNote}>{activeTrend.kind === 'video'
          ? 'Chọn từ bảng theo dõi TikTok Việt Nam ngày 06/12/2026.'
          : 'Danh sách phát trên YouTube được cập nhật theo nguồn.'}</Text>
        <View style={styles.form}>
          {activeTrend.items.filter(matchesGenre).map(({ title, id }) => {
            const link = activeTrend.kind === 'playlist' ? `https://www.youtube.com/playlist?list=${id}` : videoLink(id);
            const selected = video?.watchUrl === link;
            return (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }}
                onPress={() => openLink(link)} style={[styles.choice, selected && styles.selectedChoice]}>
                <Text style={styles.choiceText}>{title}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>}

      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}

      {isWeb && video && <YouTubePlayback source={video} onClose={() => setVideo(null)} onOpen={openOnYouTube} />}

      {activeArtist && <View style={styles.choices}>
        <Text style={styles.choiceLabel}>Chọn ca sĩ</Text>
        <View style={styles.form}>
          {availableArtists.map((item) => (
            <Pressable
              key={item.artist}
              accessibilityRole="button"
              accessibilityState={{ selected: activeArtist === item }}
              onPress={() => setSelectedArtist(item)}
              style={[styles.choice, activeArtist === item && styles.selectedChoice]}
            >
              <Text style={styles.choiceText}>{item.artist}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.form}>
          {activeArtist.songs.filter(matchesGenre).map(({ id, title }) => {
            const link = videoLink(id);
            const selected = video?.watchUrl === link;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`Mở ${title} trên YouTube`}
                accessibilityState={{ selected }}
                onPress={() => openLink(link)}
                style={[styles.choice, selected && styles.selectedChoice]}
              >
                <Text style={styles.choiceText}>{title}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>}
      {collections.length > 0 && <View style={styles.choices}>
        <Text style={styles.choiceLabel}>Tuyển tập nhạc Việt</Text>
        <View style={styles.form}>
          {collections.map(({ id, title }) => (
            <Pressable key={id} accessibilityRole="button" onPress={() => openLink(videoLink(id))} style={styles.choice}>
              <Text style={styles.choiceText}>{title}</Text>
            </Pressable>
          ))}
        </View>
      </View>}
      {!activeTrend && !activeArtist && collections.length === 0 && (
        <Text style={styles.sourceNote}>Chưa có video được gắn nhóm này. Bạn vẫn có thể dán link YouTube để nghe.</Text>
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 14, padding: 16, marginBottom: 24, backgroundColor: COLORS.surface2, borderRadius: 14 },
  form: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  input: { flex: 1, minWidth: 170, padding: 12, color: COLORS.text, borderWidth: 1, borderColor: COLORS.borderStrong, borderRadius: 8 },
  submit: { backgroundColor: COLORS.ok, padding: 12, borderRadius: 8 },
  submitText: { color: COLORS.bg, fontWeight: '600' },
  choices: { gap: 10 },
  choiceLabel: { color: COLORS.text, fontWeight: '600' },
  sourceNote: { color: COLORS.muted, fontSize: 13 },
  choice: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.borderStrong },
  selectedChoice: { borderColor: COLORS.ok },
  choiceText: { color: COLORS.text },
  error: { color: COLORS.danger },
  link: { color: COLORS.ok, paddingVertical: 6 },
});
