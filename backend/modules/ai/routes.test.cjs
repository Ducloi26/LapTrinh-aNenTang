const assert = require('node:assert/strict');
const { test } = require('node:test');
const express = require('express');
const { parseRuleIntent } = require('./rule-intent.cjs');
const { validateIntent } = require('./intent-schema.cjs');
const { createAIRouter } = require('./routes.cjs');
const { createJourneyDraft } = require('./journey-engine.cjs');

const tracks = Array.from({length:40},(_,i)=>({id:`10000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,
  title:`Bài ${i+1}`,duration:'3:02',energy:30+i, audioUrl:`https://test.invalid/${i}.mp3`}));

async function fixture(run, config = {}, selectTracks = (input, found) => found.slice(0,input.count), providerIntent = input => input.rule) {
  const called = [];
  const manager = { async analyze(input) { called.push({analysis:input}); return {provider:input.ruleConfidence < 0.9 ? 'cloudflare' : 'rule_based',intent:providerIntent(input)}; },
    status:()=>({providers:[]}), configure:()=>({providers:[]}), probe:()=>({ok:true}) };
  const engine = { async recommend(input) {
    called.push({recommendation:input});
    const found=tracks.filter(track=>!input.excludedTrackIds.includes(track.id));
    const result=selectTracks(input,found);
    return Array.isArray(result) ? {tracks:result} : result;
  }, async feedback(input) { called.push({feedback:input}); return {saved:true}; } };
  const serverAuth = { async authenticate(token) {
    if (!['owner','other','admin'].includes(token)) throw Error('unauthorized');
    return {user:{id:token,role:token==='admin' ? 'admin' : 'user',email:'secret@test.invalid'}};
  }, respondError(res) { return res.sendStatus(401); } };
  const app=express();
  app.use(express.json());
  app.use('/api/ai',createAIRouter({config,manager,engine,serverAuth}));
  const server=app.listen(0,'127.0.0.1');
  if (!server.listening) await new Promise(resolve=>server.once('listening',resolve));
  async function request(route,body,auth='owner',method=body ? 'POST' : 'GET') {
    const response=await fetch(`http://127.0.0.1:${server.address().port}/api/ai/${route}`,{method,
      headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth}`},body:body?JSON.stringify(body):undefined});
    return {status:response.status,body:await response.json().catch(()=>null),headers:response.headers};
  }
  try { await run(request,called); }
  finally { await new Promise(resolve=>server.close(resolve)); }
}

test('music rules support Vietnamese aliases, negation, title, ranges, TikTok and flexible duration',()=>{
  const rule=text=>parseRuleIntent(text).rule;
  const tiktok=rule('Cho tao 20 bai nhac hot TikTok');
  assert.ok(validateIntent(tiktok));
  assert.equal(tiktok.song_count,20);
  assert.equal(tiktok.trending_only,true);
  assert.deepEqual(rule('Tao muon nghe Son Tung nhung khong nghe remix').excluded_genres,['Remix']);
  assert.deepEqual(rule('Tao không thích nhạc rap, gợi ý nhạc nhẹ nhàng').excluded_genres,['Rap']);
  assert.deepEqual(rule('Đừng nghe rap và Phan Mạnh Quỳnh').excluded_artists,['phan manh quynh']);
  assert.deepEqual(rule('Cho tao nhac kieu Long Non La').preferred_artists,['Long Nón Lá']);
  assert.equal(rule('Nhac giong Bong Hoa No Muon').intent,'similar');
  assert.ok(rule('Tìm bài "Sóng Gió"').mood_tags.includes('exact_song'));
  assert.equal(rule('Tao khong buon, chi hoi met').mood_tags.includes('sad'),false);
  assert.ok(rule('Cho tao nhac nhe nhang nhung dung buon qua').mood_tags.includes('avoid_sad'));
  const study=rule('Tao hoc bai 25 phut, khong muon nghe nhac co loi');
  assert.equal(study.instrumental,true);
  assert.equal(study.duration_minutes,25);
  assert.equal(rule('Tao playlist nhac chill mot tieng ruoi').duration_minutes,90);
  assert.equal(rule('Tao dang buon').needs_clarification,true);
  const tempo=rule('Nhạc BPM 70-95');
  assert.deepEqual([tempo.bpm_min,tempo.bpm_max],[70,95]);
});

test('Vietnamese topics distinguish Tết, military service, weddings and historical requests',()=>{
  const prompts = [
    ['Cho tao nghe nhạc Tết', ['tet']],
    ['Cho tao nhạc nhập ngũ buồn', ['enlistment','sad']],
    ['Cho tao nhạc giống Nhập Ngũ Mất Em', ['enlistment','heartbreak'], {intent:'similar', reference_songs:['nhap ngu mat em']}],
    ['Tao sắp đi nghĩa vụ, muốn nghe nhạc chia tay người yêu', ['enlistment','heartbreak','sad']],
    ['Cho tao nhạc Tết giống Tết Bình An', ['tet'], {intent:'similar', reference_songs:['tet binh an']}],
    ['Cho tao nhạc Xuân Remix mở trong nhà', ['spring'], {preferred_genres:['Remix']}],
    ['Tao đi làm xa, Tết này không về được', ['tet_away','tet','homesick']],
    ['Cho tao nhạc đám cưới miền Tây', ['wedding','mekong']],
    ['Cho tao nhạc TikTok đời đầu', ['tiktok_early'], {trending_only:false}],
    ['Cho tao nhạc trẻ thời 2015–2020', ['young_music'], {release_year_min:2015, release_year_max:2020}],
    ['Muốn nghe nhạc chủ đề chờ đợi người yêu', ['waiting']],
  ];
  for (const [prompt, tags, expected={}] of prompts) {
    const {rule,ruleConfidence}=parseRuleIntent(prompt);
    assert.equal(ruleConfidence,0.94,prompt);
    assert.ok(validateIntent(rule),prompt);
    assert.equal(rule.activity,null,prompt);
    assert.deepEqual(rule.preferred_artists,[],prompt);
    assert.equal(rule.intent,expected.intent || 'recommend',prompt);
    assert.ok(tags.every(tag=>rule.mood_tags.includes(tag)),prompt);
    for (const [key,value] of Object.entries(expected)) assert.deepEqual(rule[key],value,prompt);
  }
  assert.ok(parseRuleIntent('Cho tao nhạc cưới').rule.mood_tags.includes('wedding'));
  assert.ok(!parseRuleIntent('Nhạc cho ngày cuối tuần').rule.mood_tags.includes('wedding'));
  assert.equal(parseRuleIntent('Đổi bài khác').rule.intent,'replace');
});

test('a missing reference and historical fallback are disclosed rather than labeled as exact hits',()=>fixture(async request=>{
  const similar=await request('assistant',{message:'Cho tao nhạc giống Nhập Ngũ Mất Em'});
  assert.equal(similar.body.tracks.length,3);
  assert.match(similar.body.message,/chưa tìm được bản phát.*gần chủ đề/);
  const old=await request('assistant',{message:'Cho tao nhạc TikTok đời đầu',conversationId:similar.body.conversationId});
  assert.equal(old.body.intent.intent,'recommend');
  assert.deepEqual(old.body.intent.mood_tags,['tiktok_early']);
  assert.match(old.body.message,/1 bài có ghi nhận TikTok đời đầu.*2 bài cùng giai đoạn/);
},{},(input,found)=>({tracks:found.slice(0,3),metadata:input.intent.mood_tags.includes('tiktok_early')
  ? {sameEraCount:2} : {missingReference:true,relatedCount:3}})));

test('HTTP keeps artist, mood and exclusion through turns, accepts feedback only for own offered tracks and replaces without repeats',()=>fixture(async (request,called)=>{
  const first=await request('assistant',{message:'Cho tao nghe nhac Jack'});
  assert.equal(first.status,200);
  const id=first.body.conversationId;
  const trackId=first.body.tracks[0].id;
  assert.equal(first.body.provider,'rule_based');
  const sad=await request('assistant',{message:'Lấy mấy bài buồn thôi',conversationId:id});
  assert.ok(sad.body.intent.mood_tags.includes('sad'));
  assert.deepEqual(sad.body.intent.preferred_artists,['Jack']);
  const noRap=await request('assistant',{message:'Vẫn như lúc nãy nhưng bỏ nhạc rap',conversationId:id});
  assert.deepEqual(noRap.body.intent.excluded_genres,['Rap']);
  assert.equal((await request('feedback',{conversationId:id,trackId,rating:'dislike'},'other')).status,400);
  assert.equal((await request('feedback',{conversationId:id,trackId:tracks[39].id,rating:'dislike'})).status,400);
  assert.equal((await request('feedback',{conversationId:id,trackId,rating:'dislike'})).status,200);
  const replacement=await request('assistant',{message:'Đổi bài khác',action:'replace',conversationId:id});
  assert.equal(replacement.status,200);
  assert.ok(replacement.body.tracks.every(track=>!first.body.tracks.some(prior=>prior.id===track.id)));
  assert.ok(called.at(-1).recommendation.excludedTrackIds.includes(trackId));
  assert.equal((await request('assistant',{message:'nhạc Jack',conversationId:id},'other')).status,404);
  const journey=await request('assistant',{message:'Tạo Music Journey',action:'journey',conversationId:id,
    selection:{durationMinutes:25,activity:'sleep',trackIds:[replacement.body.tracks[0].id]}});
  assert.equal(journey.status,200);
  assert.equal(journey.body.journey.durationMinutes,25);
  assert.equal(journey.body.journey.stages.length,4);
  assert.equal(journey.body.intent.activity,'sleep');
}));

test('HTTP keeps obvious personal data local, gates admin by account role and rate limits spam',()=>fixture(async (request,called)=>{
  assert.equal((await request('assistant',{message:'Nhạc Jack'},'anon')).status,401);
  assert.equal((await request('admin')).status,403);
  assert.equal((await request('admin',undefined,'admin')).status,200);
  const privateResult=await request('assistant',{message:'Email của tôi là example@test.invalid, mở nhạc'});
  assert.equal(privateResult.body.provider,'rule_based');
  assert.equal(called.length,0);
  const limited=await request('assistant',{message:'nhạc Jack'});
  assert.equal(limited.status,429);
  assert.ok(limited.headers.get('retry-after'));
},{AI_HTTP_REQUESTS_PER_USER_PER_MINUTE:'2'}));

test('complex eligible wording reaches provider manager without account fields',()=>fixture(async (request,called)=>{
  const result=await request('assistant',{message:'Tôi muốn nghe rock nhưng còn tùy thuộc chất nhạc trong những đoạn điệp khúc rất khác nhau'});
  assert.equal(result.body.provider,'cloudflare');
  assert.ok(!JSON.stringify(called[0].analysis).includes('secret@test.invalid'));
}));

test('tiredness and denied sadness are distinguished across consecutive turns',()=>fixture(async request=>{
  const sad=await request('assistant',{message:'Tao đang buồn'});
  const next=await request('assistant',{conversationId:sad.body.conversationId,message:'Tao không buồn, chỉ hơi mệt.'});
  assert.equal(next.body.intent.current_mood,null);
  assert.ok(!next.body.intent.mood_tags.includes('sad'));
  assert.match(next.body.message,/hơi mệt.*thư giãn hay tỉnh táo/);
  assert.equal(parseRuleIntent('Tao không buồn ngủ, chỉ hơi mệt.').rule.activity,null);
}));

test('sleepiness, the empathy choice and an explicit breakup request all get distinct responses',()=>fixture(async (request,called)=>{
  const sleepy=await request('assistant',{message:'đang buồn ngủ'});
  assert.equal(sleepy.body.intent.current_mood,'night_serenade');
  assert.match(sleepy.body.message,/dễ ngủ hay tỉnh táo/);
  assert.ok(!sleepy.body.intent.mood_tags.includes('sad'));
  const empathy=await request('assistant',{message:'đồng cảm',conversationId:sleepy.body.conversationId});
  assert.equal(empathy.body.provider,'rule_based');
  assert.equal(empathy.body.intent.goal,'Đồng cảm');
  assert.equal(empathy.body.tracks.length,3);
  const breakup=await request('assistant',{message:'nhạc thất tình',conversationId:empathy.body.conversationId});
  assert.equal(breakup.body.provider,'rule_based');
  assert.equal(breakup.body.intent.target_mood,'heartbreak_healing');
  assert.ok(breakup.body.intent.mood_tags.includes('heartbreak'));
  assert.equal(called.at(-1).recommendation.count,3);
  assert.match(breakup.body.message,/chủ đề thất tình/);
}));

test('enlistment starts a new topic even after sleep recommendations',()=>fixture(async (request,called)=>{
  const sleep=await request('assistant',{message:'Cho tao nhạc để ngủ'});
  assert.equal(sleep.body.intent.activity,'sleep');
  const enlistment=await request('assistant',{message:'sắp đi nhập ngũ',conversationId:sleep.body.conversationId});
  assert.equal(enlistment.body.intent.activity,null);
  assert.equal(enlistment.body.intent.intent,'clarify');
  assert.equal(enlistment.body.provider,'rule_based');
  assert.match(enlistment.body.message,/lấy tinh thần.*nhập ngũ/);
  assert.equal(called.at(-1).analysis.context.activity,null);
  const music=await request('assistant',{message:'lấy tinh thần',conversationId:enlistment.body.conversationId});
  assert.equal(music.body.intent.activity,null);
  assert.equal(music.body.intent.target_mood,'energy_boost');
  assert.equal(music.body.tracks.length,3);
  assert.match(music.body.message,/để lấy tinh thần/);
  for (const text of ['sap di nhap ngu','Sắp đi nhập ngủ','Sắp đi nghĩa vụ quân sự']) {
    const result=parseRuleIntent(text);
    assert.equal(result.rule.activity,null,text);
    assert.equal(result.rule.needs_clarification,true,text);
  }
  assert.equal(parseRuleIntent('Sắp đi ngủ').rule.activity,'sleep');
  assert.equal(parseRuleIntent('Sắp nhập ngũ, muốn nghe nhạc để dễ ngủ').rule.activity,'sleep');
}));

test('ungrounded hard constraints from a provider do not hide songs',()=>fixture(async request=>{
  const response=await request('assistant',{
    message:'Tìm cho mình nhạc hợp với lúc ngồi nhìn mưa ngoài cửa sổ, còn tùy thuộc tâm trạng, không nghe remix.',
  });
  const {intent,tracks,provider}=response.body;
  assert.equal(provider,'cloudflare');
  assert.equal(tracks.length,3);
  assert.deepEqual(intent.preferred_artists,[]);
  assert.deepEqual(intent.preferred_genres,[]);
  assert.deepEqual(intent.reference_songs,[]);
  assert.deepEqual(intent.excluded_genres,['Remix']);
  assert.deepEqual([intent.bpm_min,intent.bpm_max,intent.energy_min,intent.energy_max,intent.instrumental],[null,null,null,null,null]);
  assert.equal(intent.trending_only,false);
  assert.ok(!intent.mood_tags.includes('tiktok'));
},{},(input,found)=>input.intent.bpm_min || input.intent.preferred_genres.length || input.intent.trending_only ? [] : found.slice(0,input.count),
  input=>({...input.rule,bpm_min:20,bpm_max:300,energy_min:0,energy_max:100,instrumental:false,preferred_artists:['Đồng Cảm'],
    preferred_genres:['V-Pop'],reference_songs:['Bài hát khác'],trending_only:true,mood_tags:['sad','tiktok'] })));

test('a new music topic discards previous search filters and keeps explicit exclusions',()=>fixture(async request=>{
  const trending=await request('assistant',{message:'Cho tao 20 bài hot TikTok, đừng lấy remix.'});
  const breakup=await request('assistant',{message:'nhạc thất tình',conversationId:trending.body.conversationId});
  assert.equal(breakup.body.intent.trending_only,false);
  assert.equal(breakup.body.intent.song_count,null);
  assert.deepEqual(breakup.body.intent.excluded_genres,['Remix']);
  assert.ok(!breakup.body.intent.mood_tags.includes('tiktok'));
  const follow=await request('assistant',{message:'Vẫn như lúc nãy, thêm 5 bài',conversationId:breakup.body.conversationId});
  assert.ok(follow.body.intent.mood_tags.includes('heartbreak'));
  assert.deepEqual(follow.body.intent.excluded_genres,['Remix']);
  assert.equal(follow.body.tracks.length,5);
}));

test('a music style description reaches the provider without becoming an artist filter',()=>fixture(async (request,called)=>{
  const next=await request('assistant',{
    message:'Muốn nghe nhạc kiểu đoạn đầu nhẹ như đang dạo phố, về sau lên nhịp vừa phải để có hứng vẽ. Không lấy rap.',
  });
  assert.equal(next.body.provider,'cloudflare');
  assert.deepEqual(next.body.intent.preferred_artists,[]);
  assert.deepEqual(next.body.intent.excluded_genres,['Rap']);
  assert.equal(next.body.intent.activity,null);
  assert.equal(next.body.intent.instrumental,null);
  assert.equal(next.body.intent.bpm_min,null);
  assert.equal(next.body.intent.target_mood,'creative_spark');
  assert.ok(called.at(-1).recommendation.intent.mood_tags.includes('calm'));
  assert.match(next.body.message,/chưa có dữ liệu nhịp độ theo từng đoạn/);
},{},undefined,input=>({...input.rule,preferred_artists:['đoạn đầu nhẹ'],activity:'meditation',instrumental:false,bpm_min:65})));

test('instrumental search widens only when requested and keeps activity, duration and exclusions',()=>fixture(async request=>{
  const first=await request('assistant',{message:'Tao học bài 25 phút, không muốn nghe nhạc có lời, bỏ rap.'});
  assert.equal(first.body.tracks.length,0);
  assert.equal(first.body.intent.instrumental,true);
  assert.equal(first.body.relaxLabel,'Cho phép cả nhạc có lời');
  assert.match(first.body.message,/được xác nhận không lời/);
  const second=await request('assistant',{message:'Tìm bài gần nhất theo điều kiện hiện có',action:'relax',conversationId:first.body.conversationId});
  assert.equal(second.body.tracks.length,3);
  assert.equal(second.body.intent.instrumental,null);
  assert.equal(second.body.intent.duration_minutes,25);
  assert.equal(second.body.intent.activity,'deep_work');
  assert.deepEqual(second.body.intent.reference_songs,[]);
  assert.deepEqual(second.body.intent.excluded_genres,['Rap']);
  assert.match(second.body.message,/lúc học/);
  assert.equal((await request('assistant',{message:'Mở rộng tìm kiếm',action:'relax',conversationId:second.body.conversationId})).status,400);
},{},(input,found)=>input.intent.instrumental ? [] : found.slice(0,input.count)));

test('partial TikTok results give an explicit option to find only the missing number of tracks elsewhere',()=>fixture(async request=>{
  const partial=await request('assistant',{message:'Cho tao 20 bài nhạc hot TikTok, đừng lấy remix.'});
  assert.equal(partial.body.tracks.length,6);
  assert.match(partial.body.message,/6\/20 bài có dữ liệu TikTok/);
  assert.match(partial.body.relaxLabel,/nguồn khác/);
  const extra=await request('assistant',{message:partial.body.relaxLabel,action:'relax',conversationId:partial.body.conversationId});
  assert.equal(extra.body.tracks.length,14);
  assert.equal(extra.body.intent.trending_only,true);
  assert.ok(!extra.body.intent.mood_tags.includes('tiktok'));
  assert.deepEqual(extra.body.intent.excluded_genres,['Remix']);
  assert.ok(extra.body.tracks.every(track=>!partial.body.tracks.some(previous=>previous.id===track.id)));
  assert.match(extra.body.message,/14 bài thịnh hành từ các nguồn xếp hạng khác/);
},{},(input,found)=>found.slice(0,input.intent.mood_tags.includes('tiktok') ? 6 : input.count)));

test('replacing an exact song switches to similarity and preserves existing exclusions',()=>fixture(async (request,called)=>{
  const exact=await request('assistant',{message:'Tìm bài "Sóng Gió", đừng lấy remix'});
  assert.ok(exact.body.intent.mood_tags.includes('exact_song'));
  const next=await request('assistant',{message:'Đổi bài khác',action:'replace',conversationId:exact.body.conversationId});
  assert.equal(next.status,200);
  assert.equal(next.body.intent.intent,'similar');
  assert.equal(next.body.intent.mood_tags.includes('exact_song'),false);
  assert.deepEqual(next.body.intent.excluded_genres,['Remix']);
  assert.ok(called.at(-1).recommendation.excludedTrackIds.length);
}));

test('self-introduction stays local and a ninth exclusion cannot silently disappear',()=>fixture(async (request,called)=>{
  const privateResult=await request('assistant',{message:'Mình là Nguyễn Văn An, cho mình nhạc khác tùy thuộc giai đoạn và tâm trạng'});
  assert.equal(privateResult.body.provider,'rule_based');
  assert.equal(called.length,0);
  const room=await request('assistant',{message:'Nghe nhạc Jack'});
  const id=room.body.conversationId;
  const rejected=await request('assistant',{conversationId:id,message:'Đừng nghe rap và bolero và rock và edm và truyen thong và cach mang và ballad và pop và lofi'});
  assert.equal(rejected.status,400);
  assert.ok(!called.some(entry=>entry.recommendation?.intent.excluded_genres.length === 8));
}));

test('journey target 25 and 90 minutes reports actual recordings and four different stages',()=>{
  for (const duration of [25,90]) {
    const draft=createJourneyDraft(tracks,{duration_minutes:duration,activity:'sleep'});
    const chosen=draft.stages.flatMap(stage=>stage.tracks);
    assert.equal(draft.durationMinutes,duration);
    assert.equal(draft.actualSeconds,chosen.length*182);
    assert.ok(Math.abs(draft.actualSeconds-duration*60)<=182*2);
    assert.equal(new Set(chosen.map(track=>track.id)).size,chosen.length);
    assert.equal(draft.stages.length,4);
  }
});
