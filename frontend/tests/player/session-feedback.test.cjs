const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadModule } = require('./test-support.cjs');

function storageFixture() {
  const values = new Map();
  return { '@react-native-async-storage/async-storage': { default: {
    async getAllKeys() { return [...values.keys()]; },
    async multiGet(keys) { return keys.map(key => [key, values.get(key) ?? null]); },
    async setItem(key, value) { values.set(key, value); },
    async removeItem(key) { values.delete(key); },
  } } };
}

test('feedback measures a whole session across tracks without counting pause, buffer or seeks', async () => {
  const mocks = storageFixture();
  const { ListeningFeedbackStore, readPendingFeedback } = loadModule('services/session-feedback.ts', mocks);
  const { ListeningHistoryTracker } = loadModule('services/listening-history-tracker.ts');
  const store = new ListeningFeedbackStore();
  let now = 0;
  const history = [];
  const tracker = new ListeningHistoryTracker(record => history.push(record), () => now, undefined,
    (seconds, journey) => store.record('account-a', seconds, journey));
  const journey = { id: 'journey', title: 'Focus', moodBefore: 'deep_focus' };
  const context = { journeyId: journey.id, feedbackJourney: journey };
  const progress = (position, elapsed, isPlaying = true, isBuffering = false) => {
    now = elapsed * 1000;
    tracker.update({ position, duration: 120, isPlaying, isBuffering });
  };

  tracker.setUser('account-a');
  tracker.begin('track-a', context);
  progress(0, 0); progress(2, 2, false); progress(2, 50, false);
  progress(2, 51); progress(3, 52, false, true); progress(3, 77, false, true);
  tracker.seeking(); progress(100, 80); progress(104, 84);
  tracker.setUser(null);
  tracker.begin('track-b', context);
  progress(0, 85); progress(3, 88, false);

  const recovered = await readPendingFeedback('account-a');
  assert.equal(recovered.listenedSeconds, 10);
  assert.equal(recovered.journey.title, 'Focus');
  assert.equal(history[0].listenedSec, 7);
  assert.equal(history[0].feedbackJourney, undefined);
  assert.equal(store.finish().id, recovered.id);
  assert.equal(store.finish(), null);
});

test('reopening reads the unfinished checkpoint only for its owner and a submitted session is removed', async () => {
  const mocks = storageFixture();
  const { ListeningFeedbackStore } = loadModule('services/session-feedback.ts', mocks);
  const store = new ListeningFeedbackStore();
  store.record('account-a', 3.4);
  store.record('account-a', 2.9);

  const reopened = loadModule('services/session-feedback.ts', mocks);
  assert.equal(await reopened.readPendingFeedback('account-b'), null);
  const session = await reopened.readPendingFeedback('account-a');
  assert.equal(session.listenedSeconds, 6);
  await reopened.removePendingFeedback(session);
  assert.equal(await reopened.readPendingFeedback('account-a'), null);
});
