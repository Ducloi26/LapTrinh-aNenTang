const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRecommendationEngine } = require('./recommendation.cjs');
const { metadataFromManifest } = require('./catalog-metadata.cjs');
const { parseRuleIntent } = require('./rule-intent.cjs');

const origin = 'https://music.example.test';
const NOW = Date.parse('2026-12-08T00:00:00Z');
const uuid = id => `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`;
const userId = uuid(90000);

function track(id, title, artist, genre, options = {}) {
  return { id: uuid(id), title, artists: { name: artist }, genre, duration_sec: 180, play_count: 10,
    audio_url: `${origin}/tracks/${id}.mp3`, cover_url: '', ...options };
}

function fixture(rows, personal = {}, extra = {}) {
  const queries = [];
  const probes = [];
  const feedback = [];
  const database = {
    async rpc(name, args) {
      queries.push({ name, ...args });
      const filtered = rows.filter(row => !row.deleted_at && row.metadata?.play_allowed !== false
        && (!args.p_after || row.id > args.p_after) && (!args.p_track_ids || args.p_track_ids.includes(row.id)));
      return { data: filtered.slice(0, args.p_limit), error: null };
    },
    from(table) {
      return {
        select() { return this; },
        eq(key, value) { assert.equal(key, 'user_id'); assert.equal(value, userId); return this; },
        order() { return this; },
        limit() { return this; },
        maybeSingle() { return this; },
        then(resolve) { return Promise.resolve({ data: personal[table] || null }).then(resolve); },
        async upsert(row) { feedback.push(row); return { error: null }; },
      };
    },
  };
  const engine = createRecommendationEngine({ database, audioOrigins: [origin], now: () => NOW, loadMetadata: async () => new Map(),
    fetchImpl: async (url, options) => {
      probes.push(url);
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Range, 'bytes=0-0');
      return new Response(new Uint8Array([1]), { status: url.endsWith('8888.mp3') ? 404 : 206, headers: { 'content-type': 'audio/mpeg' } });
    }, ...extra });
  return { engine, queries, probes, feedback };
}

test('traverses the backend catalogue beyond 200 rows and recognizes Vietnamese artist aliases', async () => {
  const rows = Array.from({ length: 720 }, (_, index) => track(index + 1, `Bài số ${index + 1}`, 'Nghệ sĩ khác', 'Pop'));
  rows.push(track(721, 'Sóng Gió', 'Jack – J97', 'Nhạc trẻ'));
  const { engine, queries } = fixture(rows);
  const response = await engine.recommend({ intent: { preferred_artists: ['J97'] }, userId });
  assert.deepEqual(response.tracks.map(item => item.title), ['Sóng Gió']);
  assert.equal(response.metadata.catalogueSize, 721);
  assert.ok(queries.some(query => query.p_after === uuid(500)));
  await engine.recommend({ intent: { preferred_artists: ['Jack'] }, userId });
  assert.equal(queries.filter(query => !query.p_track_ids).length, 3);
});

test('enforces hard exclusions, vocal metadata, unknown BPM, and session rejections ahead of Music DNA', async () => {
  const rows = [
    track(1, 'Một ngày đẹp', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 62, instrumentalness: 97 } }),
    track(2, 'Ngày mai (Remix)', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 62, instrumentalness: 97 } }),
    track(3, 'Cơn mưa', 'Sơn Tùng M-TP', 'Nhạc Rap', { track_features: { bpm: 62, instrumentalness: 97 } }),
    track(4, 'Tháng tư', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 62, instrumentalness: 5 } }),
    track(5, 'Buổi chiều', 'Sơn Tùng M-TP', 'Pop', { metadata: { instrumental: true } }),
    track(6, 'Ngày vui', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 61, instrumentalness: 93 } }),
    track(7, 'Mùa xuân', 'Sơn Tùng M-TP, Jack', 'Pop', { track_features: { bpm: 60, instrumentalness: 95 } }),
    track(8, 'Bình yên', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 70, instrumentalness: 82 } }),
    track(9, 'Ký ức', 'Sơn Tùng M-TP', 'Pop', { track_features: { bpm: 60, instrumentalness: 90 } }),
  ];
  const { engine } = fixture(rows, {
    user_dna_preferences: { vocal_preference: 100 }, user_favorites: [{ track_id: uuid(2) }, { track_id: uuid(4) }],
    moodflow_ai_track_feedback: [{ track_id: uuid(9), reaction: 'dislike' }],
  });
  const response = await engine.recommend({ intent: { preferred_artists: ['Sơn Tùng'], excluded_artists: ['Jack'],
    excluded_genres: ['Remix', 'rap'], instrumental: true, bpm_min: 55, bpm_max: 64 }, userId, excludedTrackIds: [uuid(6)] });
  assert.deepEqual(response.tracks.map(item => item.id), [uuid(1)]);
  assert.match(response.tracks[0].reason, /Có thông tin bản không lời/);
});

test('strict TikTok requests require real recent chart metadata rather than popularity', async () => {
  const rows = [
    track(1, 'Có ghi nhận', 'A', 'Pop', { metadata: { tiktok_rank: 3, tiktok_chart_date: '2026-12-06' } }),
    track(2, 'Nhiều người nghe', 'A', 'Pop', { play_count: 99999 }),
    track(3, 'Thịnh hành năm ngoái', 'A', 'Pop', { metadata: { tiktok_rank: 1, tiktok_chart_date: '2025-12-01' } }),
    track(4, 'Chỉ có Spotify', 'A', 'Pop', { metadata: { chart_rank: 5, chart_date: '2026-12-06' } }),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({ intent: { trending_only: true, mood_tags: ['tiktok'] }, count: 20, userId });
  assert.deepEqual(response.tracks.map(item => item.id), [uuid(1)]);
  assert.match(response.tracks[0].reason, /Hạng 3 TikTok/);
  const other = await engine.recommend({ intent: { trending_only: true, mood_tags: ['other_trending_sources'] }, count: 20, userId });
  assert.deepEqual(other.tracks.map(item => item.id), [uuid(4)]);
});

test('similarity anchors to a real recording and missing references produce no invented matches', async () => {
  const rows = [
    track(1, 'Sóng Gió', 'Jack – J97', 'Nhạc Pop', { track_features: { bpm: 70, energy: 44 } }),
    track(2, 'Bạc Phận', 'J97', 'Nhạc Pop', { track_features: { bpm: 73, energy: 46 } }),
    track(3, 'Gió mùa', 'B', 'Rap'),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({ intent: { intent: 'similar', reference_songs: ['Song Gio'] }, userId });
  assert.deepEqual(response.tracks.map(item => item.id), [uuid(2)]);
  assert.match(response.tracks[0].reason, /Gần với Sóng Gió/);
  const direct = await engine.recommend({ intent: { intent: 'recommend', reference_songs: ['Sóng Gió'], mood_tags: ['exact_song'] }, userId });
  assert.deepEqual(direct.tracks.map(item => item.id), [uuid(1)]);
  const related = await engine.recommend({ intent: { intent: 'more', reference_songs: ['Sóng Gió'] }, userId });
  assert.deepEqual(related.tracks.map(item => item.id), [uuid(2)]);
  assert.equal((await engine.recommend({ intent: { intent: 'similar', reference_songs: ['Không tồn tại'] }, userId })).reason, 'reference_not_found');
});

test('enlistment similarity falls back to playable themes without pretending the reference exists', async () => {
  const rows = [
    track(1, 'Chuyện chúng mình', 'A', 'Pop', {metadata:{tags:['Tình yêu người lính']}}),
    track(2, 'Chờ em nơi xa', 'B', 'Ballad', {metadata:{tags:['Yêu xa']}}),
    track(3, 'Đêm khó ngủ', 'C', 'Ambient', {play_count:800000}),
    track(4, 'Một ngày hành quân', 'D', 'Pop', {metadata:{tags:['Người lính']}}),
  ];
  const { engine } = fixture(rows);
  const intent = parseRuleIntent('Cho tao nhạc giống Nhập Ngũ Mất Em').rule;
  const response = await engine.recommend({intent,userId});
  assert.equal(response.metadata.missingReference,true);
  assert.equal(response.metadata.relatedCount,3);
  assert.deepEqual(new Set(response.tracks.map(item=>item.id)),new Set([uuid(1),uuid(2),uuid(4)]));
  assert.match(response.tracks.find(item=>item.id===uuid(1)).reason, /tình yêu người lính/);
  assert.match(response.tracks.find(item=>item.id===uuid(2)).reason, /yêu xa/);
  assert.match(response.tracks.find(item=>item.id===uuid(4)).reason, /người lính/);
});

test('seasonal ranking prefers the original by default and distinguishes remix evidence from umbrella genres', async () => {
  const rows = [
    track(1, 'Chúc Tết (Remix)', 'A', 'Pop', {metadata:{tags:['Tết Nguyên Đán'],version:'Remix'}}),
    track(2, 'Chúc Tết', 'A', 'Pop', {metadata:{tags:['Tết Nguyên Đán'],version:'Bản gốc'}}),
    track(3, 'Mùa xuân trước cửa', 'B', 'Nhạc điện tử / EDM / Remix / Vinahouse', {metadata:{tags:['Mùa xuân'],version:'Bản gốc'}}),
    track(4, 'Buổi tối ngoài phố (Remix)', 'C', 'Pop'),
    track(5, 'Đón xuân (Remix)', 'D', 'Pop', {metadata:{tags:['Mùa xuân'],version:'Remix'}}),
  ];
  const { engine } = fixture(rows);
  const intent = prompt => parseRuleIntent(prompt).rule;
  const tet = await engine.recommend({intent:intent('Cho tao nghe nhạc Tết'),userId});
  assert.equal(tet.tracks[0].id,uuid(2));
  assert.ok(!tet.tracks.some(item=>item.id===uuid(4)));
  const remix = await engine.recommend({intent:intent('Cho tao nhạc Xuân Remix mở trong nhà'),userId});
  assert.deepEqual(remix.tracks.map(item=>item.id),[uuid(5),uuid(1),uuid(3)]);
  assert.equal(remix.metadata.otherVersionCount,1);
  assert.match(remix.tracks[2].reason,/Phiên bản khác/);
});

test('wedding searches exclude a recording about the mouse-wedding painting despite an ambiguous tag', async () => {
  const rows = [
    track(1, 'Đám Cưới Chuột', 'A', 'Pop', {metadata:{tags:['Đám cưới']},play_count:800000}),
    track(2, 'Đám cưới quê mình', 'B', 'Pop', {metadata:{tags:['Đám cưới','Miền Tây']}}),
  ];
  const {engine} = fixture(rows);
  const response = await engine.recommend({intent:parseRuleIntent('Cho tao nhạc đám cưới miền Tây').rule,userId});
  assert.deepEqual(response.tracks.map(item=>item.id),[uuid(2)]);
  assert.equal(response.metadata.relatedCount,0);
});

test('historical TikTok and release-year filtering use their respective evidence', async () => {
  const rows = [
    track(1, 'Bản có ghi nhận cũ', 'A', 'Pop', {metadata:{release_year:2014,historical_tiktok_rank:2,historical_tiktok_date:'2021-12-31',tiktok_rank:20,tiktok_chart_date:'2026-12-08'}}),
    track(2, 'Bản cùng thời', 'B', 'Pop', {metadata:{release_year:2019},play_count:200000}),
    track(3, 'Bản mới hôm nay', 'C', 'Pop', {metadata:{release_year:2025,tiktok_rank:1,tiktok_chart_date:'2026-12-08'}}),
    track(4, 'Chưa xác minh năm', 'D', 'Pop'),
    track(5, 'Bản phát hành năm 2015', 'E', 'Pop', {metadata:{release_date:'2015-03-01'}}),
    track(6, 'Tuyển tập nhạc cách mạng', 'F', 'Nhạc cách mạng', {metadata:{release_year:2016}}),
  ];
  const { engine } = fixture(rows);
  const old = await engine.recommend({intent:parseRuleIntent('Cho tao nhạc TikTok đời đầu').rule,userId});
  assert.deepEqual(old.tracks.map(item=>item.id),[uuid(1),uuid(2)]);
  assert.equal(old.metadata.sameEraCount,1);
  assert.match(old.tracks[0].reason,/Có ghi nhận TikTok đời đầu/);
  assert.match(old.tracks[1].reason,/Phát hành năm 2019, cùng giai đoạn/);
  const years = await engine.recommend({intent:parseRuleIntent('Cho tao nhạc trẻ thời 2015–2020').rule,userId});
  assert.deepEqual(years.tracks.map(item=>item.id),[uuid(2),uuid(5)]);
});

test('does not infer a song is upbeat when the user explicitly rules out sadness', async () => {
  const rows = [
    track(1, 'Buổi sáng buồn', 'A', 'Pop', { track_features: { valence: 72 }, metadata: { tags: ['Thất tình'] } }),
    track(2, 'Không có đủ dữ liệu', 'A', 'Pop'),
    track(3, 'Giá trị valence thấp', 'A', 'Pop', { track_features: { valence: 22 } }),
    track(4, 'Ngày mới vui vẻ', 'A', 'Pop', { metadata: { mood_tags: ['Vui vẻ'] } }),
    track(5, 'Bài được phân tích', 'A', 'Pop', { track_features: { valence: 62 } }),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({ intent: { mood_tags: ['avoid_sad'] }, userId });
  assert.deepEqual(response.tracks.map(item => item.id), [uuid(4), uuid(5)]);
});

test('uses quiet catalogue tags for sleep, explains the match and avoids duplicate arrangements', async () => {
  const rows = [
    track(1, 'Nhạc hip-hop', 'A', 'Hip-hop', {play_count:900000}),
    track(2, 'Bản acoustic Demo', 'B', 'Acoustic'),
    track(3, 'Trước lúc ngủ (Lofi Version)', 'C', 'R&B', {metadata:{version:'Lo-fi'}}),
    track(4, 'Trước lúc ngủ', 'C', 'R&B', {metadata:{tags:['Nhạc chill']}}),
    track(5, 'Bình yên', 'D', 'Pop', {metadata:{tags:['Thư giãn']}}),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({intent:{activity:'sleep',target_mood:'calm_unwind'}, userId, count:2});
  assert.deepEqual(response.tracks.map(t=>t.id),[uuid(3),uuid(5)]);
  assert.ok(response.tracks.every(t=>/phù hợp nghe trước giờ ngủ/.test(t.reason)));
});

test('breakup recommendations can fill from title evidence when a recording has no imported mood tags', async () => {
  const rows = [
    track(1, 'Vui trong nắng', 'A', 'Pop', {play_count:800000}),
    track(2, 'Cuối tuần', 'B', 'Ballad', {metadata:{tags:['Thất tình']}}),
    track(3, 'Ngày đầu sau chia tay', 'C', 'Pop'),
    track(4, 'Hết yêu', 'D', 'Pop'),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({intent:{target_mood:'heartbreak_healing',mood_tags:['heartbreak','sad']},userId,count:3});
  assert.deepEqual(response.tracks.map(item=>item.id),[uuid(2),uuid(3),uuid(4)]);
  assert.equal(response.tracks[0].reason,'Có thẻ Thất tình trong kho');
  assert.match(response.tracks[1].reason,/Tiêu đề nhắc đến chuyện chia tay/);
});

test('empathy prefers recordings with mood evidence over a demo with estimated features', async () => {
  const rows = [
    track(1, 'Mưa nhẹ Demo', 'Demo', 'Acoustic', {track_features:{energy:25,valence:35,is_estimated:true}}),
    track(2, 'Gặp nhau (Acoustic)', 'B', 'Pop', {metadata:{version:'Acoustic',tags:['Thất tình']}}),
    track(3, 'Nhạc về đêm', 'C', 'Ballad', {metadata:{tags:['Tâm trạng']}}),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({intent:{current_mood:'night_serenade',target_mood:'melancholy_chill',mood_tags:['empathy','sad']},userId,count:2});
  assert.deepEqual(response.tracks.map(item=>item.id),[uuid(2),uuid(3)]);
  assert.ok(response.tracks.every(item=>/thất tình|tâm trạng/i.test(item.reason)));
});

test('motivation prefers catalogue tags over demos and recordings about breakups', async () => {
  const rows = [
    track(1, 'Nhạc Demo', 'A', 'Pop', {track_features:{energy:90,valence:80,is_estimated:true}}),
    track(2, 'Sắp chia tay', 'B', 'Ballad', {metadata:{tags:['Thất tình']}}),
    track(3, 'Ngày vui', 'C', 'Pop', {metadata:{tags:['Vui vẻ']}}),
    track(4, 'Lên đường', 'D', 'Pop', {metadata:{tags:['Năng lượng']}}),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({intent:{target_mood:'energy_boost',goal:'Lấy tinh thần',mood_tags:['energetic']},userId,count:2});
  assert.deepEqual(response.tracks.map(item=>item.id),[uuid(4),uuid(3)]);
  assert.ok(response.tracks.every(item=>/Có thẻ/.test(item.reason)));
});

test('a missing enlistment reference prefers songs about military love over unrelated breakup songs', async () => {
  const rows = [
    track(1, 'Chia tay rồi', 'A', 'Pop', { metadata: { tags: ['Thất tình'] } }),
    track(2, 'Ngày xa nhau', 'B', 'Ballad', { metadata: { tags: ['Thất tình'] } }),
    track(3, 'Bức thư gửi anh', 'C', 'Ballad', { metadata: { tags: ['Tình yêu người lính', 'Yêu xa'] } }),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({
    intent: { intent: 'similar', reference_songs: ['Nhập Ngũ Mất Em'], mood_tags: ['enlistment', 'heartbreak', 'sad'] },
    userId,
  });
  assert.equal(response.metadata.missingReference, true);
  assert.equal(response.tracks[0].id, uuid(3));
  assert.match(response.tracks[0].reason, /tình yêu người lính/);
  assert.doesNotMatch(response.tracks[1].reason, /nhập ngũ/);
});

test('estimated vocal features alone do not pass the explicit instrumental filter', async () => {
  const rows = [
    track(1, 'Chưa xác minh', 'A', 'Pop', {track_features:{is_estimated:true,instrumentalness:100}}),
    track(2, 'Bản không lời', 'A', 'Pop', {metadata:{instrumental:true}}),
  ];
  const { engine } = fixture(rows);
  const response = await engine.recommend({intent:{instrumental:true},userId});
  assert.deepEqual(response.tracks.map(t=>t.id),[uuid(2)]);
});

test('fresh eligibility and audio probes remove denied, deleted, unreachable, and untrusted sources', async () => {
  const rows = [
    track(1, 'Có âm thanh', 'A', 'Pop'), track(2, 'Ẩn sau cache', 'A', 'Pop'),
    track(3, 'Từ chối phát', 'A', 'Pop', { metadata: { play_allowed: false } }),
    track(4, 'URL lạ', 'A', 'Pop', { audio_url: 'https://some-other-host.test/private' }),
    track(8888, 'Không còn audio', 'A', 'Pop'),
  ];
  const { engine, probes, feedback } = fixture(rows);
  assert.deepEqual((await engine.recommend({ userId })).tracks.map(item => item.id), [uuid(1), uuid(2)]);
  rows[1].deleted_at = '2026-12-08T00:00:00Z';
  assert.deepEqual((await engine.recommend({ userId })).tracks.map(item => item.id), [uuid(1)]);
  assert.ok(probes.every(url => url.startsWith(origin)));
  assert.deepEqual(await engine.feedback({ userId, trackId: uuid(2), reaction: 'dislike' }), { saved: false, reason: 'track_unavailable' });
  assert.deepEqual(await engine.feedback({ userId, trackId: uuid(1), reaction: 'like' }), { saved: true });
  assert.equal(feedback[0].user_id, userId);
});

test('optional manifest exposes only bounded chart and release fields with verified track identity', () => {
  const metadata = metadataFromManifest({ supabase_track_id: uuid(1), ingestion_status: 'published', playback_verified: true,
    tiktok_vietnam_ranks: { 7: 9, 30: 17 }, tiktok_chart_date: '2026-12-06', release_year: 2026, artist: 'ignored' });
  assert.equal(metadata.tiktok_rank, 9);
  assert.equal(metadata.release_year, 2026);
  assert.equal(metadata.artist, undefined);
  assert.equal(metadataFromManifest({ ingestion_status: 'published' }), null);
});
