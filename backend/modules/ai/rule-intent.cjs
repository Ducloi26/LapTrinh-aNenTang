const { emptyIntent } = require('./intent-schema.cjs');
const { requestedThemes, releaseRange, EARLY_TIKTOK_QUERY } = require('./music-themes.cjs');

const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')
  .replace(/[“”‘’]/g, '"').replace(/[–—]/g, '-').replace(/[^a-z0-9\s.,;!?"/-]/g, ' ').replace(/\s+/g, ' ').trim();
const firstMatch = (text, rules) => rules.find(([pattern]) => pattern.test(text))?.[1] ?? null;
const bounded = (number, min, max) => Number.isSafeInteger(number) && number >= min && number <= max ? number : null;

const moods = [
  [/\b(that tinh|chia tay|tan vo)\b/, 'heartbreak_healing'], [/\b(buon ngu|dem khuya)\b/, 'night_serenade'],
  [/\b(buon|stress|chan|lo lang|ap luc|cang thang|tam trang)\b/, 'melancholy_chill'],
  [/\b(vui|hao hung|phan khoi)\b/, 'euphoric_bliss'], [/\b(chill|binh yen|thu gian|nhe nhang|yen tinh)\b/, 'calm_unwind'],
  [/\b(tap trung|nang suat)\b/, 'deep_focus'], [/\b(nang luong|tinh tao|bung no|lay tinh than)\b/, 'energy_boost'],
  [/\b(sang tao|ve tranh|co hung ve)\b/, 'creative_spark'],
];
const activities = [
  [/\b(hoc|on thi|lam viec|deadline|code|tap trung)\b/, 'deep_work'], [/\b(gym|tap luyen|the duc|chay bo)\b/, 'workout'],
  [/\b(thien|meditation)\b/, 'meditation'], [/\b(ngu)\b/, 'sleep'],
];
const people = [
  ['Jack', /\b(jack(?: j ?97)?|j ?97|trinh tran phuong tuan)\b/], ['Sơn Tùng M-TP', /\b(son tung(?: m ?t ?p)?|mtp|sep tung)\b/],
  ['Long Nón Lá', /\b(long non la|longnonla)\b/], ['Khánh Trung', /\b(khanh trung)\b/],
  ['HIEUTHUHAI', /\b(hieuthuhai|hieu thu hai)\b/], ['Mỹ Tâm', /\b(my tam|hoa mi toc nau)\b/],
  ['Đen', /\b(den vau)\b/], ['Hòa Minzy', /\b(hoa minzy)\b/], ['Đạt G', /\b(dat g|datg)\b/],
  ['Thái Học', /\bthai hoc\b/], ['Đỗ Ngọc Thắng', /\bdo ngoc thang\b/],
  ['Hana Cẩm Tiên', /\b(?:hana cam tien|cam tien)\b/], ['Thiên Tú', /\bthien tu\b/], ['Hương Ly', /\bhuong ly\b/],
  ['K-ICM', /\bk[- ]?icm\b/], ['Masew', /\bmasew\b/], ['DatKaa', /\b(?:datkaa|dat kaa)\b/], ['APJ', /\bapj\b/],
  ['Châu Khải Phong', /\bchau khai phong\b/], ['Đình Dũng', /\bdinh dung\b/], ['Phát Huy T4', /\bphat huy t4\b/],
  ['Lê Bảo Bình', /\ble bao binh\b/], ['Du Thiên', /\bdu thien\b/], ['Hồ Việt Trung', /\bho viet trung\b/],
  ['Hồ Quang Hiếu', /\bho quang hieu\b/], ['Khởi My', /\bkhoi my\b/], ['Bảo Thy', /\bbao thy\b/],
  ['Tăng Duy Tân', /\btang duy tan\b/], ['Quang Hùng MasterD', /\b(?:quang hung(?: master\s?d)?|master\s?d)\b/],
];
const genreTerms = [
  ['Rap', /\brap\b/], ['Hip-hop', /\bhip[- ]?hop\b/], ['EDM', /\b(edm|dien tu)\b/], ['Remix', /\b(remix|vinahouse)\b/],
  ['R&B', /\b(r b|rnb)\b/], ['Pop', /\b(v[- ]?pop|pop)\b/], ['Ballad', /\bballad\b/],
  ['Bolero', /\b(bolero|nhac vang)\b/], ['Rock', /\brock\b/], ['Nhạc truyền thống', /\b(truyen thong|dan ca)\b/],
  ['Nhạc cách mạng', /\b(cach mang|nhac do)\b/], ['Lo-fi', /\blo[- ]?fi\b/], ['Acoustic', /\bacoustic\b/],
  ['Slowed', /\bslowed\b/], ['Speed Up', /\b(?:speed up|speedup|sped up)\b/], ['Bản gốc', /\b(?:ban goc|original mix)\b/],
];
const description = /\b(?:doan dau|ve sau|cham dan|tang dan|luc dau|nhip (?:deu|cham|nhanh|vua)|nhe nhang|nhu the nao|dang dao pho|co hung|tap trung|thu gian|de ngu)\b|^(?:nhe|buon|that tinh|tam trang|dong cam|dong dieu)$/;
const heartbreak = /\b(?:that tinh|chia tay|tan vo)\b/;
const enlistment = /\b(?:nhap ngu|tong quan|di nghia vu(?: quan su)?)\b/;
const militaryTerms = /\b(?:nhap|xuat|tai|quan) ngu\b/g;

function describesMusic(text) {
  const folded = fold(text);
  return description.test(folded) || requestedThemes(folded, text).length > 0;
}

function quantities(text) {
  const hours = /\b(\d+(?:[.,]\d+)?|mot|nua|hai)\s*(gio|tieng)(?:\s+(ruoi))?\b/.exec(text);
  const minutes = /\b(\d{1,3})\s*phut\b/.exec(text);
  const count = /\b(\d{1,3})\s*(?:bai|ban nhac)\b/.exec(text);
  const hour = hours ? ({mot:1,nua:0.5,hai:2}[hours[1]] ?? Number(hours[1].replace(',', '.'))) : 0;
  const duration = Math.round(hour * 60 + (hours?.[3] ? 30 : 0) + (minutes ? Number(minutes[1]) : 0));
  return { duration: bounded(duration, 5, 240), count: bounded(Number(count?.[1]), 1, 100) };
}

function numericRange(text, term, min, max) {
  const pattern = new RegExp(`(?:\\b${term}\\s*(?:tu )?(\\d{1,3})(?:\\s*(?:-|den|toi)\\s*(\\d{1,3}))?|\\b(\\d{1,3})(?:\\s*(?:-|den|toi)\\s*(\\d{1,3}))?\\s*${term}\\b)`);
  const hit = pattern.exec(text);
  const a = bounded(Number(hit?.[1] ?? hit?.[3]), min, max);
  const b = bounded(Number(hit?.[2] ?? hit?.[4]), min, max);
  return a === null ? [null, null] : [b === null ? a : Math.min(a, b), b === null ? a : Math.max(a, b)];
}

function parseRuleIntent(raw) {
  const text = fold(raw).replace(/\b(ko|khg|k)\b/g, 'khong').replace(/\b(tik tok|tiktok)\b/g, 'tiktok');
  const excluded = [];
  // Split negated clauses while preserving instrumental wording and later affirmative requests.
  const positive = text.replace(/\b(?:khong (?:muon |thich |can )?(?:nghe|lay|chon)|khong thich(?=\s+(?:nhac|bai|ca si)\b)|khong(?=\s+remix\b)|dung(?: nghe| lay| chon)?|bo(?: qua)?|loai(?: bo)?)\s+([^,;.!?]+?)(?=\s+(?:nhung|ma|chi muon|con|goi y)\b|[,;.!?]|$)/g,
    (_match, part) => { excluded.push(part); return ' '; });
  const negative = excluded.join(' ');
  const negatedMoods = [];
  const affirmed = positive.replace(/\b(?:khong|chang)\s+(?:he\s+)?(?:buon ngu|buon|met|vui|that tinh|ap luc|cang thang|ngu)\b/g, match => {
    const mood = firstMatch(match, moods);
    if (mood) negatedMoods.push(mood);
    return ' ';
  });
  const goalStart = /\b(?:muon|can|mong|de)\b/.exec(affirmed);
  const current = goalStart ? affirmed.slice(0, goalStart.index) : affirmed;
  const goalText = goalStart ? affirmed.slice(goalStart.index + goalStart[0].length) : '';
  const withoutSleepiness = value => value.replace(/\b(?:buon ngu|mat ngu|thieu ngu)\b/g, '');
  const activityText = value => withoutSleepiness(value).replace(militaryTerms, ' ');
  const activity = firstMatch(activityText(goalText), activities) ?? firstMatch(activityText(affirmed), activities);
  const enlistmentContext = enlistment.test(affirmed);
  const directRequest = /\b(cho|tim|goi y|playlist|nhac)\b/.test(current) && !/\b(dang|cam thay|hoi|vua)\b/.test(current);
  const currentMood = directRequest ? null : firstMatch(current, moods);
  const tired = !directRequest && /\bmet(?: moi)?\b/.test(current);
  const musicRequest = /\b(?:nhac|nghe|goi y)\b/.test(affirmed);
  const topicTags = requestedThemes(affirmed, raw);
  const earlyTikTok = EARLY_TIKTOK_QUERY.test(affirmed);
  const youngMusic = /\bnhac tre\b/.test(affirmed);
  const [releaseYearMin, releaseYearMax] = releaseRange(affirmed);
  const shortGoal = /^(?:(?:muon|de) )?(thu gian|tinh tao|lay tinh than)(?: hon)?[.!?]*$/.exec(affirmed.trim())?.[1];
  const empathy = /^(?:(?:muon|de) )?(?:dong cam|dong dieu)(?: hon)?[.!?]*$/.test(affirmed.trim())
    || (musicRequest && /\b(?:dong cam|dong dieu)\b/.test(affirmed));
  const soft = /\bnhac nhe\b|\b(?:chill|nhe nhang|thu gian|yen tinh|doan dau nhe)\b/.test(affirmed);
  const targetMood = firstMatch(goalText, moods) ?? ({ sleep:'calm_unwind', meditation:'calm_unwind', deep_work:'deep_focus', workout:'energy_boost' })[activity]
    ?? (directRequest ? firstMatch(current, moods) : null) ?? (empathy ? 'melancholy_chill'
      : shortGoal && shortGoal !== 'thu gian' ? 'energy_boost' : soft && (musicRequest || shortGoal) ? 'calm_unwind' : null);
  const genreOf = value => [...new Set(genreTerms.filter(([, pattern]) => pattern.test(value)).map(([label]) => label))];
  const peopleOf = value => people.filter(([, pattern]) => pattern.test(value)).map(([name]) => name);
  let artists = peopleOf(affirmed);
  const excludedArtists = peopleOf(negative);
  const preferredGenres = genreOf(affirmed);
  const excludedGenres = genreOf(negative);
  const request = /\b(nhac cua|nhac kieu|nghe (?:nhac )?cua|ca si)\s+([^,;.!?]+?)(?=\s+(?:nhung|ve|de|ma|trong|mot|khong|cho)\b|[,;.!?]|$)/.exec(affirmed);
  const styleDescription = request?.[1] === 'nhac kieu' && describesMusic(request[2]);
  if (request && !styleDescription && !artists.length && !genreOf(request[2]).length) artists = [request[2].trim().slice(0, 100)];
  const generic = /\bnghe nhac\s+([a-z][a-z0-9 -]{1,55})\s*$/.exec(affirmed)?.[1];
  if (!artists.length && generic && !topicTags.length && !youngMusic && releaseYearMin === null && !describesMusic(generic) && !genreOf(generic).length && !firstMatch(generic,moods)
    && !/\b(giong|tuong tu|viet|tiktok|hot|khong|loi|cham|nhanh|bai|moi|cu)\b/.test(generic)) artists = [generic.trim()];
  for (const part of excluded.flatMap(clause => clause.split(/\b(?:va|hoac|cung voi)\b/))) {
    const candidate = part.trim().replace(/^(?:nhac (?:cua )?|bai (?:cua )?|ca si |cua )/, '');
    if (!candidate || peopleOf(candidate).length || genreOf(candidate).length
      || /\b(loi|buon|vui|cham|nhanh|nang luong|nhip|vua|nay|moi|cu|tiktok|thinh hanh|chill)\b/.test(candidate)) continue;
    excludedArtists.push(candidate.slice(0,100));
  }
  const comparison = /\b(?:giong(?: nhu)?|tuong tu|tuong dong)\s+(?:bai\s+)?([^,;.!?]+?)(?=\s+(?:nhung|ma|khong|de)\b|[,;.!?]|$)/.exec(affirmed);
  const similar = comparison && (!description.test(comparison[1])
    || /\b(?:giong(?: nhu)?|tuong tu|tuong dong)\s+bai\b/.test(comparison[0])) ? comparison : null;
  const quoted = /"([^"\n]{1,100})"/.exec(raw)?.[1];
  const song = /\b(?:tim|nghe|phat|mo)\s+(?:lai\s+)?(?:bai hat|bai)\s+([^,;.!?]+?)(?=\s+(?:nhung|ma|de|cua)\b|[,;.!?]|$)/.exec(affirmed);
  const refs = [quoted || similar?.[1] || song?.[1]].filter(Boolean).map(t => t.trim().slice(0, 100));
  const moodTags = [...topicTags];
  if (youngMusic) moodTags.push('young_music');
  if ((heartbreak.test(affirmed) || /\bnhap ngu mat em\b/.test(affirmed)) && !moodTags.includes('heartbreak')) moodTags.push('heartbreak');
  if (/\bbuon\b/.test(withoutSleepiness(affirmed)) || moodTags.includes('heartbreak') || empathy) moodTags.push('sad');
  if (empathy) moodTags.push('empathy');
  if (soft) moodTags.push('calm');
  if (targetMood === 'energy_boost' && /\blay tinh than\b/.test(affirmed)) moodTags.push('energetic');
  if (/\b(vui|phan khoi)\b/.test(affirmed)) moodTags.push('happy');
  if (/\b(buon|sau|tham)\b/.test(negative)) moodTags.push('avoid_sad');
  if (/\b(nhip cham|nhac cham|tiet tau cham)\b/.test(affirmed)) moodTags.push('slow');
  if (/\b(nhip nhanh|nhac nhanh|tiet tau nhanh)\b/.test(affirmed)) moodTags.push('fast');
  if (/\btiktok\b/.test(affirmed)) moodTags.push(earlyTikTok ? 'tiktok_early' : 'tiktok');
  if (/\b(nhac moi|moi ra|moi phat hanh)\b/.test(affirmed)) moodTags.push('new');
  if (refs.length && !similar) moodTags.push('exact_song');
  const trending = !earlyTikTok && /\b(hot|thinh hanh|trending|tiktok)\b/.test(affirmed);
  const instrumental = /\bkhong loi\b/.test(negative) ? false : /\bco loi\b/.test(negative) ? true
    : /\b(khong loi|instrumental)\b/.test(affirmed) ? true : /\bco loi\b/.test(affirmed) ? false : null;
  const {duration,count} = quantities(text);
  const [bpmMin,bpmMax] = numericRange(affirmed, 'bpm', 20, 300);
  const [energyMin,energyMax] = numericRange(affirmed, '(?:energy|nang luong)', 0, 100);
  const replace = /^doi[.!?]*$/.test(affirmed.trim()) || /\b(?:doi (?:bai|nhac|ban|di)|bai khac|goi y lai)\b/.test(affirmed);
  const intent = /\b(playlist|hanh trinh|music journey)\b/.test(affirmed) ? 'journey'
    : replace ? 'replace' : similar ? 'similar' : 'recommend';
  const explicit = Boolean(artists.length || excludedArtists.length || refs.length || preferredGenres.length || excludedGenres.length
    || activity || duration || count || instrumental !== null || trending || bpmMin !== null || energyMin !== null || releaseYearMin !== null
    || earlyTikTok || youngMusic || (topicTags.length && (musicRequest || topicTags.includes('tet_away')))
    || moodTags.some(t => ['new','slow','fast','avoid_sad'].includes(t)) || empathy || shortGoal
    || (musicRequest && targetMood) || intent !== 'recommend');
  const clarify = !explicit && Boolean(currentMood || tired || enlistmentContext) && !targetMood;
  const topicRequest = (intent === 'recommend' || intent === 'similar')
    && Boolean(artists.length || preferredGenres.length || refs.length || trending || targetMood || activity || (topicTags.length && explicit) || earlyTikTok || youngMusic || releaseYearMin !== null)
    && /^(?:nhac\b|(?:cho|goi y|tim)\s|(?:tao |toi |minh |em |tui )?(?:muon nghe|can nhac|dang\s.+\bcan\b))/.test(affirmed.trim());
  const previousTopicMentioned = /\b(?:van|luc nay|nhu cu|nhu truoc|bai do|ca si do|cung ca si|them vai bai)\b/.test(text);
  const startsNewTopic = (enlistmentContext || topicRequest || topicTags.includes('tet_away')) && !previousTopicMentioned;
  const sequence = /\b(?:doan dau|ve sau|cham dan|tang dan)\b/.test(affirmed);
  const uncertain = styleDescription || (comparison && !similar) || sequence || text.split(' ').length > 24
    || /\b(?:ngoai tru khi|trong truong hop|so voi|tuy thuoc|mac du|giai thich)\b/.test(text);
  const understood = (clarify && enlistmentContext) || (!uncertain && (explicit || (clarify && text.split(' ').length <= 10)));
  const enlistmentQuestion = /\b(?:sap|chuan bi|truoc khi)\b/.test(affirmed)
    ? 'Bạn muốn nghe nhạc để lấy tinh thần hay thư giãn trước ngày nhập ngũ?'
    : 'Bạn muốn nghe nhạc để lấy tinh thần hay thư giãn nhẹ nhàng?';
  const goal = ({deep_work:'Tập trung',meditation:'Thiền định',workout:'Tập luyện',sleep:'Dễ ngủ'})[activity]
    ?? (empathy ? 'Đồng cảm' : moodTags.includes('energetic') ? 'Lấy tinh thần'
      : ({calm_unwind:'Thư giãn',deep_focus:'Tập trung',energy_boost:'Tăng năng lượng'})[targetMood]) ?? null;
  const rule = emptyIntent({ intent: clarify ? 'clarify' : intent, current_mood:currentMood, target_mood:targetMood, activity, goal,
    duration_minutes:duration, song_count:count, preferred_artists:artists, excluded_artists:excludedArtists,
    preferred_genres:preferredGenres, excluded_genres:excludedGenres, reference_songs:refs,
    mood_tags:moodTags.slice(0,8), bpm_min:bpmMin, bpm_max:bpmMax, energy_min:energyMin, energy_max:energyMax,
    release_year_min:releaseYearMin, release_year_max:releaseYearMax,
    instrumental, trending_only:trending, confidence:understood ? 0.94 : 0.35,
    needs_clarification:clarify || (!explicit && !currentMood),
    clarification_question:clarify ? (enlistmentContext ? enlistmentQuestion
      : currentMood === 'night_serenade' ? 'Bạn muốn nghe nhạc để dễ ngủ hay tỉnh táo hơn?'
      : tired && !currentMood ? 'Bạn đang hơi mệt. Bạn muốn nghe nhạc để thư giãn hay tỉnh táo hơn?'
        : 'Bạn muốn nghe nhạc để đồng cảm, thư giãn hay dễ ngủ hơn?')
      : !explicit && !currentMood ? 'Bạn muốn nghe nhạc theo tâm trạng, tên bài hay ca sĩ nào?' : null });
  return { rule, ruleConfidence: rule.confidence, negatedMoods, tired, sequence, startsNewTopic, enlistmentContext };
}

const additive = new Set(['excluded_artists', 'excluded_genres', 'mood_tags']);
function mergeIntent(previous, parsed, explicit, negatedMoods = []) {
  const result = { ...emptyIntent(), ...previous, ...parsed };
  for (const key of Object.keys(emptyIntent())) {
    if (['intent','confidence','needs_clarification','clarification_question','response_message'].includes(key)) continue;
    const value = explicit[key];
    const model = parsed[key];
    if (Array.isArray(value)) {
      const current = value.length ? value : model?.length ? model : previous?.[key] ?? [];
      const values = additive.has(key) ? [...(previous?.[key] || []), ...current] : current;
      result[key] = [...new Map(values.map(label=>[fold(label),label])).values()].slice(0,8);
    } else result[key] = value ?? model ?? previous?.[key] ?? null;
  }
  result.trending_only = Boolean(explicit.trending_only || parsed.trending_only || previous?.trending_only);
  if (!explicit.current_mood && negatedMoods.includes(result.current_mood)) result.current_mood = null;
  if (!explicit.mood_tags.includes('sad') && negatedMoods.some(mood => ['melancholy_chill', 'heartbreak_healing'].includes(mood))) {
    result.mood_tags = result.mood_tags.filter(tag => tag !== 'sad');
  }
  if (explicit.intent !== 'recommend' && explicit.intent !== 'clarify') result.intent = explicit.intent;
  return result;
}

module.exports = { parseRuleIntent, mergeIntent, fold, describesMusic };
