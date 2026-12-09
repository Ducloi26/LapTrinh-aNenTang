const express = require('express');
const { randomUUID } = require('node:crypto');
const { createProviderManager } = require('./provider-manager.cjs');
const { createRecommendationEngine } = require('./recommendation.cjs');
const { emptyIntent, validateIntent, MOODS, ACTIVITIES } = require('./intent-schema.cjs');
const { parseRuleIntent, mergeIntent, fold, describesMusic } = require('./rule-intent.cjs');
const { createJourneyDraft } = require('./journey-engine.cjs');
const { themeForTag, themeLabel, EARLY_TIKTOK_START, EARLY_TIKTOK_END } = require('./music-themes.cjs');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIONS = ['replace','similar','more','journey','relax'];
const TTL = 30 * 60_000;
const REQUEST_KEYS = new Set(['message','conversationId','action','trackId','selection']);
const RELAX_LABELS = {
  tiktok: 'Xem thêm nhạc thịnh hành từ nguồn khác',
  instrumental: 'Cho phép cả nhạc có lời',
  search: 'Mở rộng tìm kiếm',
};
const PURPOSE = {sleep:'nghe trước giờ ngủ', meditation:'lúc thiền', deep_work:'lúc học hoặc làm việc', workout:'lúc tập luyện'};
const boundedInt = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const invalid = (res, error = 'Yêu cầu MoodFlow AI không hợp lệ.') => res.status(400).json({success:false,error});
const isTikTokTag = tag => fold(tag) !== 'tiktok early' && /\btik ?tok\b/.test(fold(tag));

function privacy(text) {
  const personal = /\b[\w.+-]+@[\w.-]+\.[\p{L}]{2,}\b|(?:\+?\d[ .-]?){9,}|https?:\/\/|\b(?:sk-|AIza)[\w-]{15,}/iu;
  const sensitive = /\b(mat khau|password|dia chi|so dien thoai|cccd|cmnd|tai khoan|ten that|ten toi|toi ten|dia diem cua toi|tu tu|tu sat|tram cam|benh|chan doan|toa thuoc|tu hai|nghi den cai chet)\b/;
  const personalName = /\b(?:minh|toi|tao|em)\s+(?:la|ten la|ten)\s+(?!(?:fan|nguoi|sinh vien|hoc sinh)\b)[a-z]+\s+[a-z]+\b/;
  const folded = fold(text);
  const permitted = !personal.test(text) && !sensitive.test(folded) && !personalName.test(folded);
  return { text: permitted ? text : '', permitted };
}

function safeContext(intent) {
  if (!intent) return {};
  return Object.fromEntries(Object.entries(intent).filter(([key]) => !['current_mood','response_message',
    'clarification_question','confidence','needs_clarification','goal'].includes(key)));
}

function groundIntent(intent, rule, text) {
  const normalized = value => fold(value).replace(/[^a-z0-9]+/g, ' ').trim();
  const request = ` ${normalized(text)} `;
  for (const key of ['preferred_artists','excluded_artists','preferred_genres','excluded_genres','reference_songs']) {
    intent[key] = intent[key].filter(value => rule[key].includes(value)
      || (!describesMusic(value) && normalized(value) && request.includes(` ${normalized(value)} `)));
  }
  for (const key of ['bpm_min','bpm_max','energy_min','energy_max','release_year_min','release_year_max']) intent[key] = rule[key];
  if (!/\b(?:loi|ca tu|giong hat|tieng hat|vocal|instrumental)\b/.test(request)) intent.instrumental = null;
  intent.trending_only = rule.trending_only;
  intent.mood_tags = intent.mood_tags.filter(tag => rule.mood_tags.includes(tag)
    || (!/\btik ?tok\b/.test(normalized(tag)) && !themeForTag(normalized(tag))
      && !['exact song','avoid sad','new','moi','young music','other trending sources'].includes(normalized(tag))));
  return intent;
}

function exceedsExclusions(...values) {
  return ['excluded_artists','excluded_genres'].some(key => new Set(values.flatMap(value=>value?.[key] || []).map(fold)).size > 8);
}

function selectionValid(value) {
  if (value === undefined) return true;
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => ['durationMinutes','activity','currentMood','targetMood','trackIds'].includes(key))
    && (value.durationMinutes == null || boundedInt(value.durationMinutes,5,240))
    && (value.activity == null || ACTIVITIES.includes(value.activity))
    && (value.currentMood == null || MOODS.includes(value.currentMood))
    && (value.targetMood == null || MOODS.includes(value.targetMood))
    && (value.trackIds == null || Array.isArray(value.trackIds) && value.trackIds.length <= 100
      && value.trackIds.every(id => typeof id === 'string' && UUID.test(id)));
}

function offerRelaxation(intent, missing, hasResults) {
  if (missing <= 0) return null;
  if (intent.mood_tags.some(isTikTokTag)) return {kind:'tiktok', count:missing};
  if (!hasResults && intent.instrumental === true) return {kind:'instrumental'};
  if (!hasResults && (intent.preferred_artists.length || intent.preferred_genres.length || intent.reference_songs.length
    || intent.trending_only || intent.mood_tags.includes('new'))) return {kind:'search'};
  return null;
}

function responseMessage({ intent, size, count, journey, reason, offer, accepted, sequence, metadata }) {
  if (reason === 'catalog_unavailable') return 'Mình chưa kết nối được kho nhạc. Bạn thử lại sau nhé.';
  if (reason === 'audio_unavailable') return 'Có bài phù hợp, nhưng nguồn phát hiện chưa phản hồi. Bạn thử lại sau nhé.';
  const earlyTikTok = intent.mood_tags.includes('tiktok_early');
  if (!size) {
    if (earlyTikTok) return 'Kho chưa đủ dữ liệu để gợi ý nhạc TikTok đời đầu hoặc bài phát hành cùng giai đoạn.';
    if (reason === 'reference_not_found') return 'Mình chưa tìm được bản phát của bài bạn nhắc đến hoặc bài cùng chủ đề trong kho.';
    if (offer?.kind === 'tiktok') return 'Kho chưa có bài phù hợp với dữ liệu TikTok còn mới.';
    if (offer?.kind === 'instrumental') return 'Kho chưa có bản phù hợp được xác nhận không lời. Bạn có muốn cho phép cả nhạc có lời không?';
    return offer ? 'Kho nhạc chưa có bài phù hợp. Bạn muốn mở rộng tìm kiếm không?'
      : 'Kho nhạc chưa có bài phù hợp với các điều kiện này.';
  }
  if (journey) return 'Mình đã xếp bài thành bốn chặng. Bạn có thể nghe thử và chỉnh trước khi lưu.';
  if (intent.intent === 'journey') return 'Chưa đủ bốn bài phù hợp để tạo đủ bốn chặng.';
  if (earlyTikTok) {
    const sameEra = metadata?.sameEraCount ?? 0;
    if (sameEra === size) return `Mình gợi ý ${size} bài phát hành trong giai đoạn ${EARLY_TIKTOK_START}–${EARLY_TIKTOK_END}. Các bài này chưa có ghi nhận TikTok đời đầu trong kho.`;
    return `Mình tìm được ${size - sameEra} bài có ghi nhận TikTok đời đầu${sameEra ? ` và thêm ${sameEra} bài cùng giai đoạn` : ''}.`;
  }
  if (intent.mood_tags.some(isTikTokTag)) {
    const found = size < count ? `${size}/${count}` : String(size);
    return `Mình tìm được ${found} bài có dữ liệu TikTok Việt Nam còn mới trong kho.`;
  }
  if (accepted?.kind === 'tiktok') return `Mình tìm thêm được ${size} bài thịnh hành từ các nguồn xếp hạng khác.`;
  const purpose = PURPOSE[intent.activity] || (intent.target_mood === 'calm_unwind' || intent.mood_tags.includes('calm') ? 'lúc thư giãn' : null);
  const quantity = size < count ? `${size}/${count}` : String(size);
  if (metadata?.missingReference) return `Mình chưa tìm được bản phát của bài bạn nhắc đến. Đây là ${size} bài gần chủ đề có thể nghe.`;
  if (metadata?.otherVersionCount) {
    const alternatives = metadata.otherVersionCount;
    return alternatives === size ? `Kho chưa có phiên bản bạn yêu cầu. Mình gợi ý ${size} bài gần chủ đề ở phiên bản khác.`
      : `Mình tìm được ${size - alternatives} bài có phiên bản bạn yêu cầu và thêm ${alternatives} bài gần chủ đề ở phiên bản khác.`;
  }
  if (intent.release_year_min != null || intent.release_year_max != null) {
    const start = intent.release_year_min, end = intent.release_year_max;
    const years = start === end ? String(start) : `${start}–${end}`;
    return `Mình tìm được ${quantity} bài có năm phát hành ghi nhận trong giai đoạn ${years}.`;
  }
  const topic = intent.mood_tags.map(tag=>themeLabel(themeForTag(fold(tag)))).find(Boolean);
  const goal = intent.goal === 'Lấy tinh thần' ? ' để lấy tinh thần' : '';
  if (topic && metadata?.relatedCount) {
    const exact = size - metadata.relatedCount;
    return exact ? `Mình tìm được ${exact} bài đúng chủ đề ${topic} và thêm ${metadata.relatedCount} bài gần chủ đề${goal}.`
      : `Kho chưa đủ bài đúng chủ đề ${topic}. Đây là ${size} bài gần chủ đề có thể nghe${goal}.`;
  }
  if (topic && topic !== 'thất tình') return `Mình tìm được ${quantity} bài cho chủ đề ${topic}${goal}.`;
  const intro = purpose ? `Mình chọn được ${quantity} bài để nghe ${purpose.replace(/^nghe /, '')}.`
    : intent.goal === 'Lấy tinh thần' ? `Mình chọn được ${quantity} bài để lấy tinh thần.`
    : intent.mood_tags.includes('heartbreak') ? `Mình chọn được ${quantity} bài cho chủ đề thất tình.`
      : intent.mood_tags.includes('empathy') ? `Mình chọn được ${quantity} bài nhạc tâm trạng để nghe khi muốn đồng cảm.`
        : `Mình chọn được ${quantity} bài từ kho MoodFlow theo yêu cầu của bạn.`;
  return sequence ? `${intro} Kho chưa có dữ liệu nhịp độ theo từng đoạn của bài.` : intro;
}

function createAIRouter({ config = {}, database, serverAuth, manager, engine, now = Date.now } = {}) {
  const router = express.Router();
  const providers = manager || createProviderManager({env:config});
  const recommendations = engine || createRecommendationEngine({ database, audioOrigins: [config.R2_PUBLIC_URL, config.SUPABASE_URL || config.EXPO_PUBLIC_SUPABASE_URL].filter(Boolean), metadataPath:config.AI_CATALOG_METADATA_PATH });
  const rooms = new Map();
  const userRequests = new Map();
  const originRequests = new Map();
  let systemRequests = {resetAt:0,count:0};
  const perUser = boundedInt(Number(config.AI_HTTP_REQUESTS_PER_USER_PER_MINUTE),1,120) ? Number(config.AI_HTTP_REQUESTS_PER_USER_PER_MINUTE) : 20;
  const overall = boundedInt(Number(config.AI_HTTP_REQUESTS_PER_MINUTE),1,2000) ? Number(config.AI_HTTP_REQUESTS_PER_MINUTE) : 200;
  const enabled = String(config.AI_ENABLED ?? 'true').toLowerCase() === 'true';

  const respondError = (res, status, code, error) => res.status(status).json({success:false,code,error});
  function withinLimits(userId) {
    const time = now();
    if (systemRequests.resetAt <= time) {
      systemRequests = {resetAt:time + 60_000,count:0};
      userRequests.clear();
      originRequests.clear();
    }
    const count = userRequests.get(userId) || 0;
    if (count >= perUser || systemRequests.count >= overall) return false;
    userRequests.set(userId, count + 1);
    systemRequests.count++;
    return true;
  }
  router.use(async (req,res,next) => {
    res.set('Cache-Control','private, no-store');
    if (systemRequests.resetAt <= now()) {
      systemRequests = {resetAt:now() + 60_000,count:0};
      userRequests.clear();
      originRequests.clear();
    }
    const address=req.ip || 'unknown';
    if ((originRequests.get(address) || 0) >= 100 || originRequests.size >= 4000 && !originRequests.has(address)) {
      return respondError(res,429,'AI_RATE_LIMIT','Bạn gửi thao tác quá nhanh. Hãy thử lại sau.');
    }
    originRequests.set(address,(originRequests.get(address)||0)+1);
    try {
      req.aiActor = await serverAuth.authenticate(/^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1]);
    } catch (error) {
      return serverAuth.respondError(res,error,'account_verify');
    }
    if (!req.aiActor?.user?.id) return respondError(res,401,'INVALID_SESSION','Bạn cần đăng nhập.');
    if (!withinLimits(req.aiActor.user.id)) {
      res.set('Retry-After', String(Math.max(1,Math.ceil((systemRequests.resetAt-now())/1000))));
      return respondError(res,429,'AI_RATE_LIMIT','Bạn gửi thao tác quá nhanh. Hãy thử lại sau.');
    }
    return next();
  });
  const guard = (handler) => async (req,res) => {
    try { return await handler(req,res); }
    catch (error) {
      if (['42P01','42883','PGRST202','PGRST205','PGRST204'].includes(error?.code)) return respondError(res,503,'AI_MIGRATION_REQUIRED','Chức năng này cần migration cơ sở dữ liệu MoodFlow AI.');
      return respondError(res,503,'AI_UNAVAILABLE','MoodFlow AI đang gặp lỗi kết nối kho nhạc. Hãy thử lại.');
    }
  };
  const admin = (handler) => guard((req,res) => req.aiActor.user.role === 'admin'
    ? handler(req,res) : respondError(res,403,'FORBIDDEN','Cần quyền quản trị.'));
  function roomFor(owner, id) {
    const room = rooms.get(id);
    return room?.owner === owner && room.expires > now() ? room : null;
  }
  function newRoom(owner) {
    for (const [id, room] of rooms) if (room.expires <= now() && !room.busy) rooms.delete(id);
    if (rooms.size >= 2000) return null;
    const id = randomUUID();
    const room = {id,owner,expires:now()+TTL,intent:null,relaxation:null,shown:new Map(),dismissed:new Set(),recent:new Set(),busy:false};
    rooms.set(id,room);
    return room;
  }

  router.post('/assistant', guard(async (req,res) => {
    if (!enabled) return respondError(res,404,'AI_DISABLED','Hybrid AI đang tắt.');
    const body = req.body;
    if (!body || Array.isArray(body) || !Object.keys(body).every(key=>REQUEST_KEYS.has(key))
      || typeof body.message !== 'string' || !body.message.trim() || body.message.length > 1000
      || (body.conversationId !== undefined && (typeof body.conversationId !== 'string' || !UUID.test(body.conversationId)))
      || (body.action !== undefined && !ACTIONS.includes(body.action))
      || (body.trackId !== undefined && (typeof body.trackId !== 'string' || !UUID.test(body.trackId)))
      || (body.selection !== undefined && (body.action !== 'journey' || !selectionValid(body.selection)))) return invalid(res);
    const owner = req.aiActor.user.id;
    const {action,trackId,selection} = body;
    const room = body.conversationId ? roomFor(owner,body.conversationId) : (!action || action === 'journey') ? newRoom(owner) : null;
    if (!room) return respondError(res, body.conversationId || action ? 404 : 429,'AI_CONVERSATION_UNAVAILABLE','Phiên AI hết hạn hoặc không khả dụng. Hãy bắt đầu câu hỏi mới.');
    if (room.busy) return respondError(res,409,'AI_REQUEST_IN_PROGRESS','Đang xử lý câu hỏi trước.');
    if (action === 'relax' && !room.relaxation) return invalid(res,'Chưa có lựa chọn mở rộng cho lượt này.');
    if (trackId && !room.shown.has(trackId) || selection?.trackIds?.some(id => !room.shown.has(id))) return invalid(res);
    room.busy = true;
    room.expires = now()+TTL;
    try {
      const accepted = action === 'relax' ? room.relaxation : null;
      const clean = privacy(body.message.trim());
      const {rule,ruleConfidence,negatedMoods,tired,sequence,startsNewTopic,enlistmentContext} = parseRuleIntent(clean.text);
      if (!clean.permitted) {
        const message = 'Hãy mô tả ngắn gọn nhạc bạn muốn nghe để MoodFlow gợi ý bài phù hợp.';
        return res.json({success:true,conversationId:room.id,provider:'rule_based',tracks:[],intent:emptyIntent({intent:'clarify',needs_clarification:true,clarification_question:message}),message});
      }
      const prior = room.intent;
      const freshTopic = !action && prior && startsNewTopic && (!prior.needs_clarification || enlistmentContext);
      const previous = freshTopic ? emptyIntent({excluded_artists:prior.excluded_artists,excluded_genres:prior.excluded_genres}) : prior;
      if (exceedsExclusions(previous,rule)) return invalid(res,'Yêu cầu tối đa 8 nghệ sĩ và 8 thể loại loại trừ. Bạn có thể rút gọn hoặc bắt đầu cuộc trò chuyện mới.');
      const ambiguousFollowUp = previous && !freshTopic && !enlistmentContext && !negatedMoods.length
        && rule.needs_clarification && (rule.current_mood || rule.target_mood);
      const {intent: analyzed,provider} = await providers.analyze({text:clean.text,context:safeContext(previous),userId:owner,
        rule,ruleConfidence:action || ambiguousFollowUp ? 1 : ruleConfidence, externalAllowed:clean.permitted,
        geminiAllowed: !tired && !rule.current_mood && !previous?.current_mood});
      let valid = groundIntent(validateIntent(analyzed) || rule, rule, clean.text);
      if (enlistmentContext && rule.activity !== 'sleep' && valid.activity === 'sleep') {
        valid = {...valid,activity:rule.activity,current_mood:rule.current_mood,target_mood:rule.target_mood,goal:rule.goal};
      }
      if (sequence) {
        // The catalogue has one set of features per recording. Treat descriptions of sections as preferences.
        valid = {...rule, target_mood:rule.target_mood ?? valid.target_mood,
          goal:rule.goal ?? valid.goal, confidence:valid.confidence};
      }
      if (exceedsExclusions(previous,rule,valid)) return invalid(res,'Có quá nhiều điều kiện loại trừ. Hãy rút gọn hoặc bắt đầu cuộc trò chuyện mới.');
      let intent = accepted ? {...previous} : mergeIntent(previous, valid, rule, negatedMoods);
      if (action || ambiguousFollowUp) {
        intent.needs_clarification = false;
        intent.clarification_question = null;
        intent.intent = action === 'journey' ? 'journey' : action === 'similar' ? 'similar' : action === 'replace' ? 'replace'
          : previous?.intent === 'similar' ? 'similar' : 'recommend';
      }
      if (action === 'similar' && trackId) {
        intent.reference_songs = [room.shown.get(trackId).title];
        intent.mood_tags = intent.mood_tags.filter(tag=>tag!=='exact_song');
      }
      const replacing = action === 'replace' || intent.intent === 'replace';
      if ((replacing || action === 'more') && intent.mood_tags.includes('exact_song')) {
        intent.mood_tags = intent.mood_tags.filter(tag=>tag!=='exact_song');
        if (intent.reference_songs.length) intent.intent = 'similar';
      }
      if (selection) {
        intent.duration_minutes = selection.durationMinutes ?? intent.duration_minutes;
        intent.activity = selection.activity ?? intent.activity;
        intent.current_mood = selection.currentMood ?? intent.current_mood;
        intent.target_mood = selection.targetMood ?? intent.target_mood;
      }
      if (intent.intent === 'journey' && !intent.duration_minutes) intent.duration_minutes = 30;
      if (intent.intent === 'clarify' || intent.needs_clarification) {
        const question = rule.clarification_question || 'Bạn muốn nghe nhạc theo tâm trạng, tên bài hay ca sĩ nào?';
        intent = {...intent,intent:'clarify',needs_clarification:true,clarification_question:question,response_message:null};
        room.intent = intent;
        room.relaxation = null;
        return res.json({success:true,conversationId:room.id,intent,provider,tracks:[],message:question});
      }
      if (accepted?.kind === 'tiktok') {
        intent.mood_tags = [...new Set([...intent.mood_tags.filter(tag=>!isTikTokTag(tag)), 'other_trending_sources'])];
      } else if (accepted?.kind === 'instrumental') {
        intent.instrumental = null;
        if (previous?.intent === 'journey') intent.intent = 'journey';
      } else if (accepted?.kind === 'search') {
        intent.intent = 'recommend';
        intent = {...intent,preferred_artists:[],preferred_genres:[],reference_songs:[],
          mood_tags:intent.mood_tags.filter(tag=>!isTikTokTag(tag) && !['new','exact_song','other_trending_sources'].includes(tag)),
          trending_only:false};
      }
      if (!validateIntent(intent)) return invalid(res);
      const update = replacing || action === 'more' || action === 'similar' || accepted?.kind === 'tiktok';
      const allowExactReplay = !action && rule.mood_tags.includes('exact_song') && rule.reference_songs.length > 0
        && /\b(?:nghe|phat|mo) lai\b/.test(fold(clean.text));
      const excludedTrackIds = new Set([...(allowExactReplay ? [] : room.dismissed),...(update ? room.recent : [])]);
      const seedCount = selection?.trackIds?.length || 0;
      const count = intent.intent === 'journey' ? Math.min(100,Math.max(seedCount,Math.ceil(intent.duration_minutes / 2)+12))
        : accepted?.count ?? (action === 'more' ? 10 : action === 'replace' && trackId ? 1 : intent.song_count ?? 3);
      const {tracks,unavailable,metadata,reason} = await recommendations.recommend({intent,userId:owner,excludedTrackIds:[...excludedTrackIds],count,allowExactReplay});
      const verified = Array.isArray(tracks) ? tracks.filter(track=>track?.id && !excludedTrackIds.has(track.id)).slice(0,count) : [];
      const journey = intent.intent === 'journey' ? createJourneyDraft(verified,intent,selection?.trackIds) : null;
      const result = journey ? journey.stages.flatMap(stage=>stage.tracks) : intent.intent === 'journey' ? verified.slice(0,20) : verified;
      if (freshTopic) room.recent.clear();
      for (const track of result) {
        room.shown.set(track.id,track);
        room.recent.delete(track.id);
        room.recent.add(track.id);
      }
      while (room.shown.size > 250) room.shown.delete(room.shown.keys().next().value);
      while (room.recent.size > 100) room.recent.delete(room.recent.values().next().value);
      const noMatches = !result.length || Boolean(unavailable);
      const offer = journey || ['catalog_unavailable','audio_unavailable'].includes(reason) ? null
        : offerRelaxation(intent, count - result.length, !noMatches);
      const message = responseMessage({intent,size:result.length,count,journey,reason,offer,accepted,sequence,metadata});
      room.intent = {...intent,response_message:null};
      room.relaxation = offer;
      return res.json({success:true,conversationId:room.id,intent:room.intent,provider,tracks:result,journey,
        unavailable:noMatches,canRelax:Boolean(offer),relaxLabel:offer ? RELAX_LABELS[offer.kind] : null,metadata,message});
    } finally { room.busy = false; }
  }));

  router.post('/feedback',guard(async (req,res) => {
    const {conversationId,trackId,rating} = req.body || {};
    const userId=req.aiActor.user.id;
    const room=roomFor(userId,conversationId);
    if (!room || !room.shown.has(trackId) || !['like','dislike'].includes(rating)) return invalid(res);
    if (rating === 'dislike') room.dismissed.add(trackId); else room.dismissed.delete(trackId);
    const persisted = await recommendations.feedback({userId,trackId,reaction:rating});
    return res.json({success:true,persisted:persisted?.saved === true});
  }));

  router.get('/playlists',guard(async (req,res) => {
    const userId=req.aiActor.user.id;
    const {data,error}=await database.from('moodflow_ai_playlists').select('id,title,track_ids,created_at')
      .eq('user_id',userId).order('created_at',{ascending:false}).limit(50);
    if (error) throw error;
    const ids=[...new Set((data || []).flatMap(row=>row.track_ids))];
    const tracks=new Map();
    for (let offset=0; offset<ids.length; offset+=100) {
      const batch=ids.slice(offset,offset+100);
      const {data:available,error:loadError}=await database.from('tracks').select('id,title,genre,duration_sec,cover_url,audio_url,artists(name)')
        .in('id',batch).is('deleted_at',null);
      if (loadError) throw loadError;
      for (const row of available || []) {
        if (!row.audio_url?.startsWith('https://')) continue;
        const artist=Array.isArray(row.artists) ? row.artists[0]?.name : row.artists?.name;
        const duration=Math.max(0,Math.floor(row.duration_sec||0));
        tracks.set(row.id,{id:row.id,title:row.title,genre:row.genre,artist:artist||'Nghệ sĩ',energy:50,cover:row.cover_url||'',
          audioUrl:row.audio_url,duration:`${Math.floor(duration/60)}:${String(duration%60).padStart(2,'0')}`});
      }
    }
    return res.json({success:true,playlists:(data||[]).map(row=>({id:row.id,title:row.title,createdAt:row.created_at,
      tracks:row.track_ids.map(id=>tracks.get(id)).filter(Boolean)}))});
  }));
  router.post('/playlists',guard(async (req,res) => {
    const {conversationId,title,trackIds}=req.body || {};
    const userId=req.aiActor.user.id;
    const room=roomFor(userId,conversationId);
    if (!room || typeof title !== 'string' || !title.trim() || title.trim().length>100 || /[\u0000-\u001f]/.test(title)
      || !Array.isArray(trackIds) || !trackIds.length || trackIds.length>100 || new Set(trackIds).size!==trackIds.length
      || trackIds.some(id=>!room.shown.has(id))) return invalid(res);
    const {data,error}=await database.rpc('moodflow_ai_save_playlist',{p_user_id:userId,p_title:title.trim(),p_track_ids:trackIds}).single();
    if (error?.code === 'P0001' && error.message === 'AI_PLAYLIST_LIMIT') return respondError(res,409,'AI_PLAYLIST_LIMIT','Thư viện AI đã lưu đủ 50 playlist.');
    if (error) throw error;
    return res.status(201).json({success:true,playlist:{id:data.id,title:data.title,createdAt:data.created_at,tracks:trackIds.map(id=>room.shown.get(id))}});
  }));

  router.get('/admin',admin((_req,res) => res.json({success:true,status:providers.status()})));
  router.patch('/admin',admin((req,res) => {
    if (!req.body || Object.keys(req.body).some(key=>!['enabled','order'].includes(key))) return invalid(res);
    try { return res.json({success:true,status:providers.configure(req.body)}); }
    catch (error) { if (error instanceof RangeError || error instanceof TypeError) return invalid(res); throw error; }
  }));
  router.post('/admin/probe',admin(async (req,res) => {
    const provider=req.body?.provider;
    if (!['cloudflare','gemini','groq','rule_based'].includes(provider)) return invalid(res);
    return res.json({success:true,result:await providers.probe(provider)});
  }));
  return router;
}

module.exports = { createAIRouter };
