const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadModule } = require('./test-support.cjs');

test('flushes the last position by account and restarts a completed track at zero', async () => {
  const values = new Map();
  const { PlaybackResumeStore } = loadModule('services/playback-resume.ts', {
    '@react-native-async-storage/async-storage': { default: {
      async getItem(key) { return values.get(key) ?? null; },
      async setItem(key, value) { values.set(key, value); },
    } },
  });
  const store = new PlaybackResumeStore();
  store.setOwner('account:a');
  store.capture('track-a', 20, 120);
  store.capture('track-a', 22, 120);
  store.setOwner('account:b');
  assert.equal(await store.read(), null);
  store.capture('track-b', 10, 100);
  store.finish('track-b');
  assert.equal((await store.read()).position, 0);
  store.setOwner('account:a');
  assert.deepEqual(JSON.parse(JSON.stringify(await store.read())), { trackId: 'track-a', position: 22, duration: 120 });
});
