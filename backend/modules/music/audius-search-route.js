const { musicGenreGroups, classifyGenre } = require('../../music-genre-groups');

const genres = new Map([
  ['Pop', 'Pop'], ['Hip-Hop/Rap', 'Hip-Hop / Rap'], ['R&B/Soul', 'R&B / Soul'],
  ['Indie', 'Indie'], ['Alternative', 'Alternative'], ['Rock', 'Rock'], ['Metal', 'Metal'],
  ['Lo-Fi', 'Lo-fi'], ['Ambient', 'Ambient'], ['Classical', 'Cổ điển'], ['Soundtrack', 'Nhạc phim'],
  ['Jazz', 'Jazz'], ['Blues', 'Blues'], ['Folk', 'Folk'], ['Country', 'Country'],
  ['Electronic', 'Nhạc điện tử'], ['House', 'House'], ['Techno', 'Techno'], ['Trance', 'Trance'],
  ['Drum & Bass', 'Drum & Bass'], ['Dubstep', 'Dubstep'], ['Disco', 'Disco'],
  ['Reggae', 'Reggae'], ['Latin', 'Latin'], ['World', 'World music'],
]);
const genreLimit = 40;
const groupPageSize = 40;
const genreCacheMs = 5 * 60 * 1000;
const groupsById = new Map(musicGenreGroups.map(group => [group.id, group]));

module.exports = function registerAudius(app, { apiKey, apiUrl, siteUrl = 'https://audius.co', fetchImpl = globalThis.fetch } = {}) {
  // Restrict configuration to the expected HTTPS API; never proxy arbitrary URLs.
  if (!apiUrl) throw new Error('Cần cấu hình AUDIUS_API_URL trong backend/.env');
  const base = new URL(apiUrl);
  if (base.protocol !== 'https:' || !['api.audius.co', 'discoveryprovider.audius.co'].includes(base.hostname)) {
    throw new Error('AUDIUS_API_URL must use an official Audius HTTPS host');
  }
  const root = base.href.replace(/\/$/, '');
  const site = new URL(siteUrl || 'https://audius.co');
  const genreCache = new Map();

  function mapTrack(track) {
    const artwork = track.artwork?.['480x480'] || track.artwork?.['150x150'];
    const link = typeof track.permalink === 'string' && track.permalink.startsWith('/') && URL.canParse(track.permalink, site)
      ? new URL(track.permalink, site) : null;
    return {
      sourceId: track.id, title: String(track.title || 'Bài hát'), artist: String(track.user?.name || 'Nghệ sĩ'),
      durationSec: Math.max(0, Number(track.duration) || 0), genre: String(track.genre || 'Khác'),
      genreGroupIds: classifyGenre(track.genre, track.tags),
      cover: typeof artwork === 'string' && /^https?:\/\//i.test(artwork) ? artwork : '',
      audioUrl: `${root}/tracks/${encodeURIComponent(track.id)}/stream?app_name=MoodFlow`,
      shareUrl: link?.origin === site.origin ? link.href : '',
      licenseUrl: '',
    };
  }

  async function fetchTracks(method, params) {
    const url = new URL(`${root}/tracks/${method}`);
    url.search = new URLSearchParams({ ...params, app_name: 'MoodFlow' }).toString();
    const response = await fetchImpl(url, { headers: apiKey ? { 'x-api-key': apiKey } : {}, signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      const error = new Error(response.status === 429 ? 'Audius đang giới hạn lượt truy cập. Hãy thử lại sau.'
        : 'Audius từ chối yêu cầu. Kiểm tra API key hoặc thử lại sau.');
      error.status = response.status === 429 ? 429 : 502;
      throw error;
    }
    const payload = await response.json();
    if (!Array.isArray(payload.data)) throw new Error('Invalid Audius response');
    const playable = payload.data.filter(t => typeof t?.id === 'string' && /^[a-z0-9]+$/i.test(t.id)
      && t.is_streamable === true && !t.is_stream_gated && !t.is_delete);
    return { playable, count: payload.data.length };
  }

  async function sendTracks(res, load) {
    try {
      const { tracks, ...page } = await load();
      return res.json({ success: true, data: tracks.map(mapTrack), ...page, testMode: false });
    } catch (error) {
      return res.status(error.status ?? 502).json({ success: false, error: error.status ? error.message
        : error.name === 'TimeoutError' ? 'Audius phản hồi quá lâu. Hãy thử lại.' : 'Không tải được dữ liệu từ Audius.' });
    }
  }

  function getGenreTracks(genre) {
    const cached = genreCache.get(genre);
    if (cached && cached.expiresAt > Date.now()) return cached.promise;

    const promise = fetchTracks('trending', { genre, time: 'allTime', limit: '60' }).then(({ playable }) => {
      const unique = new Map(playable.filter(track => track.genre === genre).map(track => [track.id, track]));
      return [...unique.values()].slice(0, genreLimit);
    }).catch(error => {
      if (genreCache.get(genre)?.promise === promise) genreCache.delete(genre);
      throw error;
    });
    genreCache.set(genre, { promise, expiresAt: Date.now() + genreCacheMs });
    return promise;
  }

  app.get('/api/audius/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const group = typeof req.query.group === 'string' ? req.query.group : 'all';
    const offset = Number(req.query.offset || 0);
    if (!q || q.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 10000
      || (group !== 'all' && !groupsById.has(group))) {
      return res.status(400).json({ success: false, error: 'Nhập từ khóa từ 1–200 ký tự và trang hợp lệ.' });
    }
    return sendTracks(res, async () => {
      const { playable, count } = await fetchTracks('search', { query: q, limit: '20', offset: String(offset) });
      const tracks = group === 'all' ? playable : playable.filter(track => classifyGenre(track.genre, track.tags).includes(group));
      return { tracks, nextOffset: count === 20 ? offset + 20 : null };
    });
  });

  app.get('/api/audius/genres', (_req, res) => res.json({
    success: true, data: Array.from(genres, ([id, label]) => ({ id, label })),
  }));

  app.get('/api/audius/genres/:genre', async (req, res) => {
    const { genre } = req.params;
    if (!genres.has(genre)) return res.status(400).json({ success: false, error: 'Thể loại Audius không hợp lệ.' });
    return sendTracks(res, async () => ({ tracks: await getGenreTracks(genre), nextOffset: null }));
  });

  app.get('/api/audius/genre-groups', (_req, res) => res.json({
    success: true, data: musicGenreGroups.map(({ id, label, description }) => ({ id, label, description })),
  }));

  app.get('/api/audius/genre-groups/:group', async (req, res) => {
    const group = groupsById.get(req.params.group);
    const all = req.params.group === 'all';
    const offset = Number(req.query.offset || 0);
    if ((!group && !all) || !Number.isInteger(offset) || offset < 0 || offset > genres.size * genreLimit) {
      return res.status(400).json({ success: false, error: 'Nhóm nhạc hoặc trang không hợp lệ.' });
    }
    return sendTracks(res, async () => {
      const sources = all ? [...genres.keys()] : group.audiusGenres;
      const lists = [];
      for (let i = 0; i < sources.length; i += 5) {
        lists.push(...await Promise.all(sources.slice(i, i + 5).map(getGenreTracks)));
      }
      if (group?.audiusQuery) {
        const { playable } = await fetchTracks('search', { query: group.audiusQuery, limit: '60' });
        lists.push(playable.filter(track => classifyGenre(track.genre, track.tags).includes(group.id)));
      }
      const tracks = new Map();
      // Interleave source genres so the first page represents the whole group.
      for (let i = 0; i < genreLimit; i++) {
        for (const list of lists) {
          const track = list[i];
          if (track) tracks.set(track.id, track);
        }
      }
      const end = offset + groupPageSize;
      return { tracks: [...tracks.values()].slice(offset, end), total: tracks.size,
        nextOffset: end < tracks.size ? end : null };
    });
  });
};
