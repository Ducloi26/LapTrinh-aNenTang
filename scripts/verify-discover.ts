import { formatCount, matchScore, UserPreferences } from '../utils/matchScore';
import { DiscoverJourney } from '../services/discoverApi';

console.log('=== TEST 1: FORMAT COUNT (formatCount) ===');
const testCounts = [
  { input: 0, expected: '0' },
  { input: 450, expected: '450' },
  { input: 1200, expected: '1.2K' },
  { input: 28400, expected: '28.4K' },
  { input: 1500000, expected: '1.5M' },
];

for (const t of testCounts) {
  const result = formatCount(t.input);
  const pass = result === t.expected;
  console.log(`- formatCount(${t.input}) = ${result} (Pass: ${pass})`);
  if (!pass) throw new Error(`formatCount test failed for ${t.input}`);
}

console.log('\n=== TEST 2: MATCH SCORE (matchScore - Non-AI) ===');
const mockJourneys: DiscoverJourney[] = [
  {
    id: 'j1',
    title: 'Cyberpunk Coding Flow',
    mood_from: 'anxious',
    mood_to: 'deep_focus',
    activity: 'deep_work',
    duration_min: 120,
    saves_count: 2840,
    play_count: 51200,
    journey_tracks: [
      {
        stage_key: 'focus',
        position: 1,
        tracks: {
          id: 't1',
          title: 'Neon Night',
          genre: 'Synthwave',
          artist_id: 'a1',
          artists: { name: 'Echo' },
        },
      },
    ],
  },
  {
    id: 'j2',
    title: 'Rainy Afternoon Calm',
    mood_from: 'melancholy_chill',
    mood_to: 'calm_unwind',
    activity: 'meditation',
    duration_min: 30,
    saves_count: 1920,
    play_count: 34500,
    journey_tracks: [
      {
        stage_key: 'relax',
        position: 1,
        tracks: {
          id: 't2',
          title: 'Mưa Nhẹ',
          genre: 'Acoustic',
          artist_id: 'a2',
          artists: { name: 'Minh An' },
        },
      },
    ],
  },
  {
    id: 'j3',
    title: 'Morning Cardio Boost',
    mood_from: 'calm',
    mood_to: 'energy_boost',
    activity: 'workout',
    duration_min: 45,
    saves_count: 2180,
    play_count: 38400,
    journey_tracks: [],
  },
];

// User 1: Working on code, feeling anxious wanting deep focus
const user1: UserPreferences = {
  moodFrom: 'anxious',
  moodTo: 'focus',
  activity: 'coding',
};

const scoreJ1User1 = matchScore(user1, mockJourneys[0]);
const scoreJ2User1 = matchScore(user1, mockJourneys[1]);
const scoreJ3User1 = matchScore(user1, mockJourneys[2]);

console.log(`- User 1 (anxious -> focus, coding):`);
console.log(`  * Cyberpunk Coding: ${scoreJ1User1}%`);
console.log(`  * Rainy Afternoon: ${scoreJ2User1}%`);
console.log(`  * Morning Cardio: ${scoreJ3User1}%`);

if (
  scoreJ1User1 === null ||
  scoreJ2User1 === null ||
  scoreJ3User1 === null
) {
  throw new Error('Configured preferences should produce match scores');
}

if (scoreJ1User1 <= scoreJ2User1 || scoreJ1User1 <= scoreJ3User1) {
  throw new Error('User 1 should match Cyberpunk Coding highest!');
}

// User 2: No mood history or selection (task 8.3 item 11)
const userNull: UserPreferences = {};
const scoreNullJ1 = matchScore(userNull, mockJourneys[0]);
const scoreNullJ2 = matchScore(userNull, mockJourneys[1]);
console.log(`- User Null (chưa có mood data):`);
console.log(`  * Cyberpunk Coding: ${scoreNullJ1}`);
console.log(`  * Rainy Afternoon: ${scoreNullJ2}`);

if (scoreNullJ1 !== null || scoreNullJ2 !== null) {
  throw new Error('Users without preferences must not receive a fake match score');
}

// Sorting "Dành cho bạn" descending by matchScore
const sortedForUser1 = [...mockJourneys].sort(
  (a, b) => (matchScore(user1, b) ?? -1) - (matchScore(user1, a) ?? -1)
);
console.log(`- Sắp xếp 'Dành cho bạn': Top 1 = ${sortedForUser1[0].title}`);

console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
