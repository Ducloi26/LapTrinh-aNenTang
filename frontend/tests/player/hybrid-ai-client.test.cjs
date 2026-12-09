const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./test-support.cjs');

function client(mock, token = 'session-token') {
  const api = loadModule('services/api-client.ts', {
    'react-native': { Platform: { OS: 'web' } },
    '@react-native-async-storage/async-storage': {},
    './backend-session': {},
  }, {
    process: { env: { EXPO_PUBLIC_BACKEND_URL: 'https://moodflow.invalid/' } },
    localStorage: { getItem: () => token },
    fetch: mock,
  });
  return loadModule('services/hybrid-ai.ts', { './api-client': api });
}

const response = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('Journey passes the active conversation and exact edited duration to authenticated backend only', async () => {
  const payload = { message: 'Tạo Music Journey', conversationId: 'conversation', action: 'journey', selection: {
    durationMinutes: 25, activity: 'deep_work', currentMood: null, targetMood: 'deep_focus', trackIds: ['track-one'],
  } };
  const api = client(async (url, options) => {
    assert.equal(url, 'https://moodflow.invalid/api/ai/assistant');
    assert.equal(options.headers.Authorization, 'Bearer session-token');
    assert.deepEqual(JSON.parse(options.body), payload);
    assert.deepEqual(Object.keys(options.headers).sort(), ['Authorization', 'Content-Type']);
    return response({ success: true, conversationId: payload.conversationId, intent: { intent: 'journey' }, tracks: [], message: 'OK' });
  });
  const result = await api.askHybridAssistant(payload);
  assert.equal(result.intent.intent, 'journey');
});

test('disabled or legacy assistant responses offer local fallback, while quota errors remain explicit', async () => {
  for (const [status, expected] of [[404, true], [429, false]]) {
    const api = client(async () => new Response('<h1>Legacy server</h1>', { status }));
    await assert.rejects(api.askHybridAssistant({ message: 'Nhạc nhẹ' }), error => api.isHybridUnavailable(error) === expected);
  }
  const noSession = client(async () => { assert.fail('unauthenticated client must not send a request'); }, null);
  await assert.rejects(noSession.askHybridAssistant({ message: 'Nhạc nhẹ' }), error => noSession.isHybridUnavailable(error));
});

test('save playlist sends only a title and labelled track IDs', async () => {
  const api = client(async (url, options) => {
    assert.equal(url, 'https://moodflow.invalid/api/ai/playlists');
    assert.deepEqual(JSON.parse(options.body), { conversationId: 'current', title: 'Nhạc học', trackIds: ['first'] });
    return response({ success: true, playlist: { id: 'playlist', tracks: [] } }, 201);
  });
  assert.equal((await api.saveAssistantPlaylist('current', 'Nhạc học', ['first'])).id, 'playlist');
});

test('adding recommendation to favorites sends an explicit state and only the track ID', async () => {
  const api = client(async (url, options) => {
    assert.equal(url, 'https://moodflow.invalid/api/tracks/like');
    assert.deepEqual(JSON.parse(options.body), { track: { id: 'track-id' }, liked: true });
    return response({ success: true, liked: true });
  });
  assert.equal(await api.addAssistantFavorite({ id: 'track-id', title: 'Do not send title' }), true);
});
