const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { loadModule } = require('./test-support.cjs');

test('Audius listening contributes to genres and rhythm without making up missing scores',()=>{
 const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
 const p=aggregateDNA([{listened_sec:20,completed:true,tracks:{genre:'R&B/Soul',track_features:{bpm:132,energy:null,valence:null,acousticness:null,instrumentalness:null}}}]);
 assert.equal(p.hasHistory,true);assert.equal(p.listeningSeconds,20);assert.equal(p.scores.rhythm,58);
 assert.equal(p.scores.energy,50);assert.equal(p.scoreCoverage.energy,0);assert.equal(p.scoreCoverage.rhythm,100);
 assert.equal(p.genreDistribution.find(g=>g.genre==='Khác').value,100);
});

test('integer model scores of 1 remain 1 percent, and analyzed Audius can qualify for Energy Chaser',()=>{
  const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const p=aggregateDNA([{listened_sec:60,completed:true,tracks:{track_features:{energy:1,instrumentalness:1,valence:1}}}]);
  assert.equal(p.scores.energy,1);assert.equal(p.scores.focus,1);
  const analyzed=aggregateDNA([{listened_sec:60,completed:true,tracks:{track_features:{energy:80,instrumentalness:12,bpm:132,is_estimated:true}}}]);
  assert.equal(analyzed.listenerIdentity.type,'energy_chaser');
});

test('DNA loads tracks without requiring primary_mood_id and retains feature scores', async () => {
  let selection;
  const records = [{ listened_sec: 60, completed: true, tracks: {
    genre: 'Ambient', track_features: {
      energy: 0.8, valence: 0.4, acousticness: 0.6,
      binaural: true, bpm: 120, instrumentalness: 0.9,
    },
  } }];
  const query = {
    select(value) { selection = value; return query; },
    eq() { return query; }, gte() { return query; }, gt() { return query; },
    order() { return query; }, async range() { return { data: records, error: null }; },
  };
  const { computeDNA } = loadModule('services/dna-service.ts', {
    '@/lib/supabase': { supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'test-user' } } }, error: null }) },
      from: () => query,
    } },
  }, { localStorage: { getItem: () => null } });
  const result = await computeDNA('test-user');
  assert.ok(result.hasHistory);
  assert.deepEqual(JSON.parse(JSON.stringify(result.scores)), {
    energy: 80, depth: 60, frequency: 100, rhythm: 50, focus: 90,
  });
  assert.ok(!selection.includes('primary_mood_id'));
  // Both authentication paths must use the same schema-compatible projection.
  const backend = fs.readFileSync(path.resolve(__dirname, '../../../backend/index.js'), 'utf8');
  assert.ok(backend.includes(`.select('${selection}')`));
});

test('Soul Healer uses mood of each listen, and ignores a conflicting track mood',()=>{
  const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const song={genre:'Electronic',primary_mood_id:'deep_focus'};
  const p=aggregateDNA([
    {listened_sec:41,mood_id:'heartbreak_healing',tracks:song},
    {listened_sec:59,mood_id:'deep_focus',tracks:song},
  ]);
  assert.equal(p.listenerIdentity.type,'soul_healer');
  assert.equal(aggregateDNA([{listened_sec:60,tracks:{primary_mood_id:'heartbreak_healing'}}]).listenerIdentity,null);
  assert.equal(aggregateDNA([{listened_sec:40,mood_id:'melancholy_chill'},{listened_sec:60}]).listenerIdentity,null);
});

test('Creative Explorer counts distinct valid session moods, including repeated plays of one song',()=>{
  const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const moods=['deep_focus','calm_unwind','energy_boost','creative_spark','euphoric_bliss','night_serenade'];
  const rows=moods.map(mood_id=>({listened_sec:6,mood_id,tracks:{id:'same-song'}}));
  assert.equal(aggregateDNA(rows).listenerIdentity.type,'creative_explorer');
  assert.equal(aggregateDNA([...rows.slice(0,5),rows[0],{listened_sec:60,mood_id:'invalid'}]).listenerIdentity,null);
});

test('Flow Seeker recognizes canonical and legacy journey activity, but requires measured BPM',()=>{
  const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const song={track_features:{bpm:120}};
  for(const row of [
    {listened_sec:60,activity_id:'deep_work',tracks:song},
    {listened_sec:60,journeys:{activity:'Làm việc sâu'},tracks:song},
    {listened_sec:60,journeys:{activity:'deep_work'},tracks:song},
  ]) assert.equal(aggregateDNA([row]).listenerIdentity.type,'flow_seeker');
  assert.equal(aggregateDNA([{listened_sec:60,activity_id:'deep_work'}]).listenerIdentity,null);
  assert.equal(aggregateDNA([{listened_sec:50,activity_id:'deep_work',tracks:song},{listened_sec:50,tracks:song}]).listenerIdentity,null);
});

test('activity labels normalize without mapping unrelated activities to Deep Work',()=>{
  const {normalizeActivityId}=loadModule('services/listening-context.ts');
  assert.equal(normalizeActivityId(' Làm việc sâu '),'deep_work');
  assert.equal(normalizeActivityId('Thiền định'),'meditation');
  assert.equal(normalizeActivityId('Giấc ngủ'),'sleep');
  assert.equal(normalizeActivityId('Tập luyện'),'workout');
  assert.equal(normalizeActivityId('Tự do'),null);
});

test('known legacy journey stages provide mood only when no session mood was saved',()=>{
  const {aggregateDNA}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const row={listened_sec:60,stage:'acknowledge',journeys:{mood_from:'melancholy_chill',mood_to:'deep_focus'}};
  assert.equal(aggregateDNA([row]).listenerIdentity.type,'soul_healer');
  assert.equal(aggregateDNA([{...row,mood_id:'calm_unwind'}]).listenerIdentity,null);
  assert.equal(aggregateDNA([{...row,stage:undefined}]).listenerIdentity,null);
});

test('measured feature groups keep priority over context groups, and placeholders cannot classify users',()=>{
  const {aggregateDNA,classifyListener}=loadModule('services/dna-service.ts',{'@/lib/supabase':{}});
  const row={listened_sec:60,completed:true,mood_id:'heartbreak_healing'};
  assert.equal(aggregateDNA([{...row,tracks:{track_features:{energy:30,instrumentalness:90}}}]).listenerIdentity.type,'deep_thinker');
  assert.equal(aggregateDNA([{...row,tracks:{track_features:{energy:80,bpm:130}}}]).listenerIdentity.type,'energy_chaser');
  assert.equal(classifyListener({energy:30,focus:90,rhythm:50},[{listened_sec:60}]),null);
});
