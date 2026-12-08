const assert = require('node:assert/strict');
const { test } = require('node:test');
const { loadModule } = require('./test-support.cjs');

const constants = loadModule('constants/moodflow.ts');
const { generateJourney } = loadModule('services/journey-generator.ts', {
  '@/constants/moodflow': constants,
});
const { normalizeSavedJourney } = loadModule('services/journey-library.ts');
const { mapTrackCatalog } = loadModule('services/track-catalog.ts', { '../lib/supabase': {} });
const { presetForMoodActivity } = loadModule('services/audio-presets.ts');
const { parseMusicRequest } = loadModule('services/ai-prompt-parser.ts', { '@/constants/moodflow': constants });
const { musicReplyText, recommendMusic } = loadModule('services/ai-music-reply.ts', { '@/constants/moodflow': constants });

test('the assistant answers a sleep and heartbreak request with playable quiet tracks from the library', () => {
  const request = parseMusicRequest('Nhạc gì hay để ngủ dành cho người thất tình?', 'deep_focus');
  assert.equal(request.activity, 'sleep');
  assert.equal(request.mood, 'heartbreak_healing');
  assert.equal(request.goal, 'calm_unwind');
  assert.match(musicReplyText(request), /chuyện tình cảm.*piano/);

  const quiet = { id: 'quiet', title: 'Piano', genre: 'Classical', bpm: 55, energy: 20, audioUrl: 'https://audio.test/piano.mp3' };
  const loud = { id: 'loud', title: 'Remix', genre: 'EDM', bpm: 140, energy: 80, audioUrl: 'https://audio.test/remix.mp3' };
  const placeholder = { ...quiet, id: 'demo', audioUrl: 'https://example.com/demo.mp3' };
  assert.deepEqual(Array.from(recommendMusic(request, [placeholder, loud, quiet, quiet]), track => track.id), ['quiet']);
  assert.equal(recommendMusic(request, []).length, 0);
  assert.equal(parseMusicRequest('Hôm nay là thứ mấy?', 'deep_focus'), null);
});

test('journeys prefer unheard tracks, deduplicate overlapping pools, and vary ties', () => {
  const tracks=Array.from({length:8},(_,i)=>({id:`id-${i}`,title:`Song ${i}`,artist:'Artist',audioUrl:`https://audio.test/${i}`,energy:50}));
  const params={moodFrom:constants.MOODS[0],moodTo:constants.MOODS[1],activity:'deep_work',duration:30,
    trackPool:Object.fromEntries(Object.keys(constants.TRACK_POOL).map(key=>[key,[...tracks,tracks[0]]])),
    recentTrackIds:['id-0','id-1'],random:()=>0.5};
  const first=generateJourney(params).stages.flatMap(s=>s.tracks.map(t=>t.id));
  assert.equal(new Set(first).size,4);assert.ok(first.every(id=>!params.recentTrackIds.includes(id)));
  let counter=0;const second=generateJourney({...params,random:()=>1-((counter++%8)/8)}).stages.flatMap(s=>s.tracks.map(t=>t.id));
  assert.notDeepEqual(first,second);
  const tiny=generateJourney({...params,trackPool:{only:[tracks[0]]}});
  assert.equal(tiny.stages.length,4);assert.ok(tiny.stages.every(s=>s.tracks[0].id==='id-0'));
});

test('customized DNA still ranks equally fresh, unused candidates by preference',()=>{
  const params={moodFrom:constants.MOODS[0],moodTo:constants.MOODS[1],activity:'deep_work',duration:30,
    trackPool:{all:[{id:'vocal',energy:50,vocal:true},{id:'instrumental',energy:50,vocal:false}]},
    preferences:{energyOffset:0,tempoOffset:0,vocalPreference:0},random:()=>0.5};
  assert.equal(generateJourney(params).stages[0].tracks[0].id,'instrumental');
});

test('real catalog tracks fill all four journey stages introduced by main', () => {
  const catalog = mapTrackCatalog([
    { id: 'quiet', title: 'Quiet', audio_url: 'https://audio.test/quiet.mp3', energy: 20 },
    { id: 'lively', title: 'Lively', audio_url: 'https://audio.test/lively.mp3', energy: 80 },
  ]);
  const journey = generateJourney({
    moodFrom: constants.moodById('deep_focus'), moodTo: constants.moodById('calm_unwind'),
    activity: 'deep_work', duration: 30, trackPool: catalog.pools,
  });
  assert.equal(journey.stages.length, 4);
  assert.equal(journey.totalMin, 30);
  assert.equal(journey.moodFromId, 'deep_focus');
  assert.equal(journey.moodToId, 'calm_unwind');
  assert.equal(journey.activityId, 'deep_work');
  assert.equal(journey.activityLabel, 'Làm việc sâu');
  for (const stage of journey.stages) {
    assert.ok(stage.tracks.length > 0, stage.key);
    for (const track of stage.tracks) assert.ok(catalog.tracks.some((source) => source.id === track.id && source.audioUrl === track.audioUrl));
  }
});

test('empty catalog cannot generate tracks without an audio source', () => {
  const journey = generateJourney({
    moodFrom: constants.MOODS[0], moodTo: constants.MOODS[1],
    activity: 'deep_work', duration: 30, trackPool: {},
  });
  assert.ok(journey.stages.every((stage) => stage.tracks.length === 0));
});

test('saved journeys normalize activity labels and persist the canonical activity code',async()=>{
  for(const activity of ['deep_work','Làm việc sâu']) {
    const journey=normalizeSavedJourney({activity,stages:[]},[]);
    assert.equal(journey.activityId,'deep_work');
    assert.equal(journey.activityLabel,'Làm việc sâu');
  }
  let body;
  const {saveGeneratedJourney}=loadModule('services/journey-library.ts',{}, {
    fetch:async(_url,options)=>{body=JSON.parse(options.body);return {ok:true};},
  });
  await saveGeneratedJourney(normalizeSavedJourney({activity:'Làm việc sâu',stages:[]},[]),'user','Name');
  assert.equal(body.activity,'deep_work');
});

test('saved journey keeps its selected songs and identity while restoring real audio', () => {
  const raw = {
    id: 'saved-journey', mood_from: 'deep_focus', mood_to: 'calm_unwind', duration_minutes: 30,
    stages: [{ key: 'custom', title: 'Saved stage', tracks: [
      { id: 'second', title: 'Second', artist: 'Artist', audioUrl: 'expired-url' },
      { title: 'Legacy', artist: 'Artist' },
    ] }],
  };
  const selected = normalizeSavedJourney(raw, [
    { id: 'first', title: 'First', artist: 'Artist', audioUrl: 'https://audio.test/first.mp3' },
    { id: 'second', title: 'Second', artist: 'Artist', audioUrl: 'https://audio.test/second.mp3' },
    { id: 'legacy', title: 'Legacy', artist: 'Artist', audioUrl: 'https://audio.test/legacy.mp3' },
  ]);
  assert.equal(selected.id, raw.id);
  assert.equal(selected.moodFromId, raw.mood_from);
  assert.equal(selected.stages.length, 1);
  assert.equal(selected.stages[0].title, 'Saved stage');
  assert.equal(selected.stages[0].key, 'custom');
  assert.equal(selected.stages[0].tracks[0].id, 'second');
  assert.equal(selected.stages[0].tracks[0].audioUrl, 'https://audio.test/second.mp3');
  assert.equal(selected.stages[0].tracks[1].id, 'legacy');
  assert.equal(raw.stages[0].tracks[0].audioUrl, 'expired-url');
});

test('new mood and activity IDs select the appropriate binaural layer', () => {
  assert.equal(presetForMoodActivity('deep_focus', 'deep_work'), 'deep-work');
  assert.equal(presetForMoodActivity('calm_unwind', 'deep_work'), 'relax');
  assert.equal(presetForMoodActivity('deep_focus', 'meditation'), 'meditation');
  assert.equal(presetForMoodActivity('deep_focus', 'sleep'), 'sleep');
});
