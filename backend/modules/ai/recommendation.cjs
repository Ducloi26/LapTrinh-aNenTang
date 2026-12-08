const { musicGenreGroups } = require('../../music-genre-groups');
const { createCatalogMetadataReader } = require('./catalog-metadata.cjs');
const { themesFromTrack, matchThemes, themeForTag, themeLabel, EARLY_TIKTOK_START, EARLY_TIKTOK_END } = require('./music-themes.cjs');

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const PAGE_SIZE = 500;
const DAY = 86_400_000;
const SCHEMA_MISSING = new Set(['42P01', '42883', 'PGRST202', 'PGRST205']);
const SELECT = 'id,title,artist_id,genre,duration_sec,cover_url,audio_url,play_count,artists(name,main_genres),track_features(bpm,energy,valence,acousticness,instrumentalness,vocal_intensity,is_estimated)';
const MOODS = {
  deep_focus: [45, 50], calm_unwind: [20, 60], energy_boost: [90, 80], heartbreak_healing: [30, 25],
  creative_spark: [65, 75], melancholy_chill: [25, 35], euphoric_bliss: [85, 95], night_serenade: [15, 45],
};
const ACTIVITY_BPM = { deep_work: [60, 100], meditation: [40, 70], workout: [120, 170], sleep: [40, 60] };
const MOOD_TAGS = {
  sad: ['buon', 'that tinh', 'tam trang', 'tram tu'], calm: ['em diu', 'binh yen', 'thu gian', 'nhac chill', 'lofi', 'ambient'],
  happy: ['vui ve', 'han hoan'], energetic: ['nang luong', 'sung suc', 'tap gym'],
  focus: ['tap trung', 'ambient', 'lofi'], sleep: ['giuong ngu', 'de ngu', 'ambient', 'nhac dem khuya'],
};
const BREAKUP_TAGS = ['that tinh', 'chia tay', 'tan vo', 'tinh vo'];
const BREAKUP_TITLE = /\b(?:that tinh|chia tay|tinh tan vo|khong con yeu|het yeu|chia xa|ly biet|mat nhau|roi xa nhau)\b/;
const MOTIVATION_TAGS = [
  ['Vui vẻ', 'vui ve'], ['Phấn khởi', 'phan khoi'], ['Hào hứng', 'hao hung'], ['Năng lượng', 'nang luong'],
];
const QUIET_STYLES = [
  ['Lo-fi', ['lofi', 'lo fi']], ['Acoustic', ['acoustic']], ['Ambient', ['ambient']], ['Piano', ['piano']],
  ['Nhạc thư giãn', ['thu gian', 'nhac chill', 'em diu']], ['Nhạc đêm khuya', ['nhac dem khuya', 'de ngu']],
];
const LOUD_STYLES = ['rap', 'hip hop', 'edm', 'remix', 'vinahouse', 'rock', 'cach mang'];
const YOUNG_MUSIC_GENRES = new Set(['pop', 'ballad', 'rap', 'rb', 'edm', 'hip_hop', 'rock']);
const ARTIST_ALIASES = {
  jack: 'jack', 'jack j97': 'jack', j97: 'jack', 'trinh tran phuong tuan': 'jack',
  'son tung': 'son tung mtp', mtp: 'son tung mtp', 'm tp': 'son tung mtp',
  'son tung m tp': 'son tung mtp', 'son tung mtp': 'son tung mtp', longnonla: 'long non la',
  'k icm': 'k icm', kicm: 'k icm', 'hieu thu hai': 'hieuthuhai',
};
const REMIX = ['remix', 'remixed', 'vinahouse', 'ban phoi lai', 'bootleg', 'rework', 'dance mix'];
const VERSIONS = [
  ['remix', REMIX], ['lo-fi', ['lo fi', 'lofi']], ['acoustic', ['acoustic']], ['slowed', ['slowed']],
  ['speed-up', ['speed up', 'speedup', 'sped up']], ['cover', ['cover']], ['live', ['live']],
];
const ORIGINAL_VERSIONS = ['ban goc', 'original', 'original mix'];
const normalize = value => typeof value === 'string' ? value.toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim() : '';
const list = value => Array.isArray(value) ? value : [];
const first = value => Array.isArray(value) ? value[0] : value;
const number = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
const contains = (text, word) => Boolean(word && (` ${text} `).includes(` ${word} `));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const genreGroups = new Map(musicGenreGroups.map(group => [group.id, [group.id, group.label, ...group.aliases, ...group.audiusGenres].map(normalize)]));

function genreIds(values) {
  const normalized = values.map(normalize).filter(Boolean);
  return [...genreGroups].filter(([, aliases]) => normalized.some(value => aliases.some(alias => contains(value, alias)))).map(([id]) => id);
}

function artistsFor(value) {
  if (typeof value !== 'string') return [];
  const names = [value, ...value.split(/[,&/;·]|\s+(?:ft\.?|featuring|feat\.?|và|and|x)\s+/iu)];
  return [...new Set(names.map(normalize).filter(Boolean).map(name => ARTIST_ALIASES[name] || name))];
}

function genreRule(value) {
  const name = normalize(value);
  const version = ORIGINAL_VERSIONS.includes(name) ? 'original' : VERSIONS.find(([, aliases])=>aliases.includes(name))?.[0];
  if (version) return { name, ids: [], version, label: value };
  return { name, ids: [...genreGroups].filter(([, aliases]) => aliases.includes(name)).map(([id]) => id) };
}

function genreMatches(track, rule, includeArtist = false) {
  const values = includeArtist ? [...track.genreValues, ...track.artistGenres] : track.genreValues;
  if (rule.version === 'original') return track.originalVersion;
  if (rule.version) return track.versions.has(rule.version);
  return rule.ids.some(value => track.genres.includes(value) || (includeArtist && track.artistGenreIds.includes(value)))
    || values.some(value => contains(value, rule.name));
}

function getUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url;
  } catch { /* Invalid source. */ }
  return null;
}

function approvedAudio(value, trustedOrigins, local) {
  const url = getUrl(value);
  return url && !url.search && !url.hash && (trustedOrigins.has(url.origin) || url.href === local?.manifest_audio_url) ? url.href : null;
}

function recent(value, now, days) {
  const timestamp = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) && timestamp <= now + DAY && now - timestamp <= days * DAY;
}

function prepareTrack(row, local, trustedOrigins) {
  const merged = { ...local, ...Object.fromEntries(Object.entries(first(row.metadata) || {}).filter(([, value]) => value !== null)) };
  if (merged.play_allowed === false || !UUID.test(row.id || '') || !row.title || row.deleted_at != null) return null;
  const audioUrl = approvedAudio(row.audio_url, trustedOrigins, local);
  const durationSeconds = number(row.duration_sec);
  if (!audioUrl || !durationSeconds || durationSeconds <= 0) return null;
  const artistRecord = first(row.artists) || row.artist || {};
  const artist = typeof artistRecord === 'string' ? artistRecord : artistRecord.name;
  const features = first(row.track_features) || row.features || {};
  const tags = [...list(local?.tags), ...list(merged.tags), ...list(merged.mood_tags)];
  const tagValues = tags.map(normalize).filter(Boolean);
  const artistGenres = list(artistRecord.main_genres).map(normalize).filter(Boolean);
  const genreValues = [row.genre, merged.version, ...list(merged.subgenres)].map(normalize).filter(Boolean);
  const titleKey = normalize(row.title);
  const breakupTag = tagValues.some(value => BREAKUP_TAGS.some(tag => contains(value, tag)));
  const recordingTitle = normalize(row.title.replace(/\s*\((?:lo[- ]?fi|acoustic|piano|remix|cover|live|slowed|speed\s*up|sped\s*up)\b[^)]*\)\s*$/iu, ''));
  const themes = themesFromTrack(row.title, [row.genre, ...tags, ...list(merged.subgenres)]);
  if (breakupTag || BREAKUP_TITLE.test(titleKey)) themes.add('heartbreak');
  const versionLabels = [normalize(merged.version), normalize(row.genre), ...tagValues];
  const versions = new Set(VERSIONS.filter(([, aliases]) => aliases.some(alias=>contains(titleKey, alias) || versionLabels.includes(alias)))
    .map(([version])=>version));
  const originalVersion = !versions.size && ORIGINAL_VERSIONS.some(alias=>contains(titleKey, alias) || versionLabels.includes(alias));
  const instrumentalness = number(features.instrumentalness);
  const vocalIntensity = number(features.vocal_intensity);
  const estimated = features.is_estimated === true;
  let instrumental = typeof merged.instrumental === 'boolean' ? merged.instrumental : null;
  if (instrumental === null) {
    if ((!estimated && instrumentalness >= 80) || [titleKey, ...genreValues, ...tagValues].some(value => contains(value, 'khong loi') || contains(value, 'instrumental'))) instrumental = true;
    else if ((!estimated && ((instrumentalness !== null && instrumentalness <= 25) || vocalIntensity >= 75)) || tagValues.includes('co loi')) instrumental = false;
  }
  return {
    id: row.id, title: row.title, titleKey, recordingTitle, artist: artist || 'Chưa rõ nghệ sĩ', artistIds: artistsFor(artist),
    genre: row.genre || '', genreValues, genres: genreIds(genreValues), artistGenres, artistGenreIds: genreIds(artistGenres), tagValues, themes, versions, originalVersion,
    breakupTag, breakupTitle: BREAKUP_TITLE.test(titleKey),
    durationSeconds: Math.round(durationSeconds), bpm: number(features.bpm), energy: number(features.energy), valence: number(features.valence),
    acousticness: number(features.acousticness), estimated,
    instrumental, audioUrl, cover: getUrl(row.cover_url)?.href || '',
    playCount: Math.max(0, number(row.play_count) ?? 0),
    trendingScore: number(merged.trending_score), trendDate: merged.trending_chart_date, chartRank: number(merged.chart_rank), chartDate: merged.chart_date,
    tiktokRank: number(merged.tiktok_rank), tiktokDate: merged.tiktok_chart_date,
    historicTikTokRank: number(merged.historical_tiktok_rank), historicTikTokDate: merged.historical_tiktok_date,
    releaseDate: merged.release_date, releaseYear: number(merged.release_year) ?? number(merged.release_date?.slice?.(0,4)),
    moodScores: Object.fromEntries(list(row.track_mood_scores || row.mood_scores).filter(value => value && value.mood_id && number(value.score) !== null).map(value => [value.mood_id, number(value.score)])),
  };
}

function overlap(a, b) { return a.some(value => b.includes(value)); }

function titleMatches(track, name) {
  return track.titleKey === name || track.recordingTitle === name
    || track.titleKey.split(/\s+(?:feat|ft|official|lyric|remix|cover|live)(?:\s|$)/u)[0].trim() === name;
}

function conditions(intent, user, excludedTrackIds, now, allowExactReplay) {
  const preferredArtists = list(intent.preferred_artists).flatMap(artistsFor);
  const excludedArtists = list(intent.excluded_artists).flatMap(artistsFor);
  const preferredGenres = list(intent.preferred_genres).map(genreRule);
  const requestedVersions = preferredGenres.filter(rule=>rule.version);
  const requestedGenres = preferredGenres.filter(rule=>!rule.version);
  const excludedGenres = list(intent.excluded_genres).map(genreRule);
  const moodTags = list(intent.mood_tags).map(normalize);
  const references = list(intent.reference_songs).map(normalize).filter(Boolean);
  const excluded = new Set(list(excludedTrackIds));
  const minBpm = number(intent.bpm_min), maxBpm = number(intent.bpm_max);
  const minEnergy = number(intent.energy_min), maxEnergy = number(intent.energy_max);
  const earlyTikTok = moodTags.includes('tiktok early');
  const requiresTikTok = !earlyTikTok && moodTags.some(value => contains(value, 'tiktok') || contains(value, 'tik tok'));
  const requestedThemes = moodTags.map(themeForTag).filter(Boolean);
  const otherTrendSources = !requiresTikTok && moodTags.includes('other trending sources');
  const requiresNew = moodTags.some(value => value === 'new' || value === 'moi');
  const requiresYoungMusic = moodTags.includes('young music');
  const requiresExact = intent.intent !== 'similar' && moodTags.includes('exact song');
  const requiresSimilar = !requiresExact && references.length > 0;
  const avoidSad = moodTags.includes('avoid sad');
  const minYear = number(intent.release_year_min), maxYear = number(intent.release_year_max);
  const trend = track => {
    const score = track.trendingScore > 0 && recent(track.trendDate, now, 30) ? track.trendingScore : 0;
    const rank = track.chartRank > 0 && recent(track.chartDate, now, 30) ? 2 + 10 / track.chartRank : 0;
    const tiktok = !otherTrendSources && track.tiktokRank > 0 && recent(track.tiktokDate, now, 30) ? 3 + 10 / track.tiktokRank : 0;
    return { score: score + rank + tiktok, tiktok, rank };
  };
  return {
    references, preferredArtists, preferredGenres, moodTags, trend, requiresTikTok, requiresSimilar, requiresExact,
    requestedThemes, requestedVersions,
    match(track, missingReference) {
      if (excluded.has(track.id) || overlap(track.artistIds, excludedArtists) || excludedGenres.some(rule => genreMatches(track, rule))) return false;
      if (user.disliked.has(track.id) && !(allowExactReplay && requiresExact && references.some(name => titleMatches(track,name)))) return false;
      if (preferredArtists.length && !overlap(track.artistIds, preferredArtists)) return false;
      if (requestedGenres.length && !requestedGenres.some(rule => genreMatches(track, rule, !track.genre))) return false;
      if (references.length && !missingReference) {
        const exact = references.some(name => titleMatches(track, name));
        if (requiresSimilar ? exact : !exact) return false;
      }
      if (avoidSad) {
        const descriptors = [...track.tagValues, ...track.genreValues];
        const sad = track.breakupTag || track.breakupTitle || ['sad', ...MOOD_TAGS.sad].some(word => descriptors.some(value => contains(value, word)))
          || (track.moodScores.melancholy_chill || 0) >= 65 || (track.moodScores.heartbreak_healing || 0) >= 65;
        const positive = ['happy', 'vui ve', 'han hoan', 'lac quan'].some(word => descriptors.some(value => contains(value, word)));
        if (sad || (track.valence !== null ? track.valence < 45 : !positive)) return false;
      }
      if (typeof intent.instrumental === 'boolean' && intent.instrumental !== track.instrumental) return false;
      if ((minBpm !== null || maxBpm !== null) && (track.bpm === null || track.bpm < (minBpm ?? 0) || track.bpm > (maxBpm ?? Infinity))) return false;
      if ((minEnergy !== null || maxEnergy !== null) && (track.energy === null || track.energy < (minEnergy ?? 0) || track.energy > (maxEnergy ?? Infinity))) return false;
      if ((minYear !== null || maxYear !== null) && (track.releaseYear === null || track.releaseYear < (minYear ?? 0) || track.releaseYear > (maxYear ?? Infinity))) return false;
      if (requiresYoungMusic && !track.genres.some(genre => YOUNG_MUSIC_GENRES.has(genre))
        && !track.tagValues.some(tag => contains(tag, 'nhac tre'))) return false;
      if (requiresNew && !(track.releaseDate ? recent(track.releaseDate, now, 180) : track.releaseYear === new Date(now).getUTCFullYear())) return false;
      const signals = trend(track);
      if ((requiresTikTok && !signals.tiktok) || (intent.trending_only === true && !signals.score)) return false;
      const {direct, adjacent} = matchThemes(requestedThemes, track.themes);
      if (requestedThemes.length && !direct.length && !adjacent.length && !(requiresExact && !missingReference)) return false;
      const versionFallback = requestedVersions.length > 0 && !requestedVersions.some(rule=>genreMatches(track, rule));
      if (versionFallback && !requestedThemes.length) return false;
      const isEarlyYear = value => value >= EARLY_TIKTOK_START && value <= EARLY_TIKTOK_END;
      const historicalHit = earlyTikTok && (track.tagValues.includes('tiktok doi dau')
        || (track.tiktokRank > 0 && isEarlyYear(number(track.tiktokDate?.slice?.(0,4))))
        || (track.historicTikTokRank > 0 && isEarlyYear(number(track.historicTikTokDate?.slice?.(0,4)))));
      if (earlyTikTok && !historicalHit && !isEarlyYear(track.releaseYear)) return false;
      return { direct, adjacent, versionFallback, historicalHit, historicalFallback:earlyTikTok && !historicalHit,
        related:missingReference || versionFallback || (earlyTikTok && !historicalHit)
          || (requestedThemes.length > direct.length && !(requiresExact && !missingReference)) };
    },
  };
}

function similarity(track, reference) {
  if (!reference) return 0;
  return (overlap(track.artistIds, reference.artistIds) ? 10 : 0) + (overlap(track.genres, reference.genres) ? 12 : 0)
    + (overlap(track.tagValues, reference.tagValues) ? 7 : 0)
    + (track.instrumental !== null && track.instrumental === reference.instrumental ? 2 : 0)
    + ['energy', 'valence', 'bpm', 'acousticness'].reduce((score, key) => track[key] === null || reference[key] === null
      ? score : score + Math.max(0, 5 - Math.abs(track[key] - reference[key]) / 12), 0);
}

function ranking(track, intent, user, rules, reference, match) {
  const reasons = [];
  const descriptors = [...track.tagValues, ...track.genreValues];
  const matchedArtist = overlap(track.artistIds, rules.preferredArtists);
  const matchedGenre = rules.preferredGenres.some(value => !value.version && genreMatches(track, value));
  const matchedVersion = rules.requestedVersions.find(value => genreMatches(track, value));
  if (matchedArtist) reasons.push(`Đúng nghệ sĩ ${track.artist}`);
  if (matchedGenre && track.genre) reasons.push(track.genre);
  if (matchedVersion) reasons.push(`Đúng bản phối yêu cầu: ${matchedVersion.label}`);
  else if (match.versionFallback) reasons.push('Phiên bản khác, gần chủ đề');
  const matchesReference = similarity(track, reference);
  if (reference && matchesReference >= 12) reasons.push(`Gần với ${reference.title} theo thông tin bài hát`);
  if (track.instrumental === true && intent.instrumental === true) reasons.push('Có thông tin bản không lời');
  const [energy, valence] = MOODS[intent.target_mood] || MOODS[intent.current_mood] || [null, null];
  // Explicit topic, reference and version matches carry more weight than popularity or account preferences.
  let explicit = (matchedArtist ? 10 : 0) + (matchedGenre || matchedVersion ? 6 : 0) + matchesReference
    + match.direct.length * 18 + match.adjacent.length * 5;
  if (match.direct.includes(rules.requestedThemes[0])) explicit += 24;
  const nearEnlistment = rules.requestedThemes[0] === 'enlistment' && !match.direct.includes('enlistment');
  if (nearEnlistment) {
    if (track.themes.has('military_love')) {
      explicit += 52;
      reasons.push('Gần chủ đề tình yêu người lính');
    } else if (track.themes.has('soldier')) {
      if (!rules.moodTags.includes('sad')) explicit += 12;
      reasons.push('Có chủ đề người lính');
    } else if (track.themes.has('long_distance') || track.themes.has('waiting')) {
      reasons.push('Gần chủ đề yêu xa và chờ đợi');
    }
  }
  const themesToExplain = match.direct.filter(theme => theme !== 'heartbreak' || !(track.breakupTag || track.breakupTitle));
  if (themesToExplain.length) reasons.push(`Phù hợp chủ đề ${themesToExplain.map(themeLabel).join(', ')}`);
  else if (match.adjacent.length && !nearEnlistment) reasons.push(`Gần chủ đề ${match.adjacent.map(themeLabel).join(', ')}`);
  if (match.historicalHit) reasons.push('Có ghi nhận TikTok đời đầu trong kho');
  if (match.historicalFallback) reasons.push(`Phát hành năm ${track.releaseYear}, cùng giai đoạn`);
  if ((intent.release_year_min != null || intent.release_year_max != null) && track.releaseYear) reasons.push(`Phát hành năm ${track.releaseYear}`);
  if (!rules.requestedVersions.length && !track.versions.size && (rules.requestedThemes.length || rules.requiresExact)) {
    explicit += track.originalVersion ? 8 : 4;
  }
  if (energy !== null && track.energy !== null) explicit += Math.max(0, 12 - Math.abs(energy - track.energy) / 6);
  if (valence !== null && track.valence !== null) explicit += Math.max(0, 8 - Math.abs(valence - track.valence) / 8);
  const mood = intent.target_mood || intent.current_mood;
  explicit += (track.moodScores[mood] || 0) * 0.12;
  const bpmRange = ACTIVITY_BPM[intent.activity];
  const empathyGoal = rules.moodTags.includes('empathy');
  const breakupGoal = rules.moodTags.includes('heartbreak') || intent.target_mood === 'heartbreak_healing';
  const motivationGoal = intent.goal === 'Lấy tinh thần';
  const quietGoal = ['sleep', 'meditation', 'deep_work'].includes(intent.activity) || intent.target_mood === 'calm_unwind'
    || rules.moodTags.includes('calm') || (empathyGoal && intent.current_mood === 'night_serenade');
  const listeningPurpose = {sleep:'nghe trước giờ ngủ', meditation:'lúc thiền', deep_work:'lúc học hoặc làm việc',
    workout:'lúc tập luyện'}[intent.activity] || 'lúc thư giãn';
  let bpmFits = false;
  const quietStyle = quietGoal && QUIET_STYLES.find(([, tags]) => tags.some(tag => descriptors.some(value => contains(value, tag))));
  if (bpmRange && track.bpm !== null) {
    const [min, max] = bpmRange;
    const distance = Math.max(min - track.bpm, track.bpm - max, 0);
    explicit += Math.max(0, 8 - distance / 7);
    bpmFits = distance === 0;
    if (bpmFits) reasons.push(`${track.bpm} BPM${track.estimated ? ' (ước tính)' : ''} phù hợp ${listeningPurpose}`);
  } else if (track.bpm !== null && (intent.bpm_min != null || intent.bpm_max != null)) reasons.push(`${track.bpm} BPM`);
  if (quietGoal) {
    if (quietStyle) {
      explicit += 15;
      reasons.push(`${quietStyle[0]} phù hợp ${listeningPurpose}`);
    } else if (track.instrumental === true) {
      explicit += 10;
      if (intent.instrumental !== true) reasons.push(`Bản không lời phù hợp ${listeningPurpose}`);
    } else if (!bpmFits && LOUD_STYLES.some(style => track.genreValues.some(value => contains(value, style)))) {
      explicit -= 10;
    }
  }
  if ((quietGoal || breakupGoal || empathyGoal || motivationGoal || rules.moodTags.includes('sad')) && !matchedArtist && !reference
    && (contains(track.titleKey, 'demo') || contains(normalize(track.artist), 'demo'))) explicit -= 40;
  if (motivationGoal) {
    const tag = MOTIVATION_TAGS.find(([, value]) => track.tagValues.some(descriptor => contains(descriptor, value)));
    if (tag) {
      explicit += 18;
      reasons.push(`Có thẻ ${tag[0]} trong kho`);
      if (descriptors.some(value => contains(value, 'lofi') || contains(value, 'lo fi'))) explicit -= 6;
    } else if (track.breakupTag || track.breakupTitle) {
      explicit -= 8;
    }
  }
  if (breakupGoal) {
    const suitedToQuiet = !quietGoal || quietStyle || bpmFits || track.instrumental === true;
    if (track.breakupTag || track.breakupTitle) {
      explicit += (track.breakupTag ? 20 : 12) * (suitedToQuiet ? 1 : 0.4);
      reasons.push(track.breakupTag ? 'Có thẻ Thất tình trong kho' : 'Tiêu đề nhắc đến chuyện chia tay');
    }
  } else if (empathyGoal) {
    if (track.breakupTag) {
      explicit += 18;
      reasons.push('Có thẻ Thất tình trong kho');
    } else if (track.tagValues.some(tag => contains(tag, 'tam trang') || contains(tag, 'tram tu'))) {
      explicit += 12;
      reasons.push('Có thẻ nhạc tâm trạng trong kho');
    } else if (track.breakupTitle) {
      explicit += 8;
      reasons.push('Tiêu đề nhắc đến chuyện chia tay');
    }
  }
  for (const tag of rules.moodTags) {
    const candidates = [tag, ...list(MOOD_TAGS[tag])];
    const matched = candidates.find(word => descriptors.some(value => contains(value, word)));
    if (matched) explicit += 6;
    if (track.bpm !== null && (tag === 'slow' || tag === 'fast')) {
      explicit += Math.max(0, 8 - Math.abs((tag === 'slow' ? 64 : 140) - track.bpm) / 10);
    }
  }
  const { score: trend, tiktok, rank } = rules.trend(track);
  if (intent.trending_only || rules.requiresTikTok) {
    explicit += Math.min(15, rules.requiresTikTok ? tiktok : trend);
    if (tiktok) reasons.push(`Hạng ${track.tiktokRank} TikTok Việt Nam`);
    else if (rank) reasons.push(`Hạng ${track.chartRank} trên bảng xếp hạng đã ghi nhận`);
  }
  if (rules.moodTags.some(tag => tag === 'new' || tag === 'moi') && track.releaseYear) reasons.push(`Phát hành năm ${track.releaseYear}`);
  if (!reasons.length && quietGoal) reasons.push('Chưa đủ dữ liệu để giải thích mức độ phù hợp với mục đích nghe');
  else if (!reasons.length && track.genre) reasons.push(track.genre);
  const toward = (value, target) => value === null || target === null ? 0 : Math.max(0, 1 - Math.abs(value - target) / 100);
  const dnaEnergy = number(user.dna.energy_score) ?? 50;
  const energyTarget = clamp(dnaEnergy + (number(user.dna.energy_offset) || 0), 0, 100);
  const bpmTarget = 105 + (number(user.dna.tempo_offset) || 0);
  const vocal = number(user.dna.vocal_preference);
  const profile = user.hasDna ? 2 * toward(track.energy, energyTarget) + toward(track.bpm, bpmTarget)
    + (track.instrumental === null ? 0 : toward(track.instrumental ? 0 : 100, vocal)) : 0;
  const life = user.heard.get(track.id);
  const liked = user.liked.has(track.id);
  const passive = (liked ? 2 : 0) + (life?.completed ? 0.5 : 0) - (life?.skipped ? 2 : 0) + profile
    + (track.genres.some(value => user.genres.has(value)) ? 1 : 0) + Math.min(2, Math.log1p(track.playCount) / 8);
  return { track, match, score: explicit * 10 + passive, reason: reasons.slice(0, 3).join(' · ') || 'Có trong kho nhạc MoodFlow' };
}

function surface(row) {
  const { track, reason } = row;
  const seconds = track.durationSeconds;
  return { id: track.id, title: track.title, artist: track.artist, genre: track.genre,
    duration: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
    durationSeconds: seconds, cover: track.cover, audioUrl: track.audioUrl, energy: track.energy ?? 50,
    ...(track.bpm !== null ? { bpm: track.bpm } : {}), ...(track.valence !== null ? { valence: track.valence } : {}),
    ...(track.instrumental !== null ? { vocal: !track.instrumental } : {}), reason };
}

function createRecommendationEngine({ database, audioOrigins = [], metadataPath, loadMetadata, fetchImpl = globalThis.fetch,
  now = Date.now, cacheTtl = 30_000, verifyPlayback = true } = {}) {
  const origins = new Set(audioOrigins.map(value => getUrl(value)?.origin).filter(Boolean));
  const readMetadata = loadMetadata || createCatalogMetadataReader(metadataPath);
  let catalogue;
  let loading;
  let rpcRetryAt = -Infinity;
  let includeMoodScores = true;
  const playback = new Map();
  const inFlightProbes = new Map();

  async function page(after, ids = null) {
    if (now() >= rpcRetryAt && typeof database.rpc === 'function') {
      const response = await database.rpc('moodflow_ai_catalog_page', { p_after: after, p_limit: PAGE_SIZE, p_track_ids: ids });
      if (!response.error) return response.data || [];
      if (!SCHEMA_MISSING.has(response.error.code)) throw response.error;
      rpcRetryAt = now() + 60_000;
    }
    function getPage(withMoodScores) {
      const fields = withMoodScores ? `${SELECT},track_mood_scores(mood_id,score)` : SELECT;
      let query = database.from('tracks').select(fields).is('deleted_at', null).not('audio_url', 'is', null).neq('audio_url', '');
      if (after) query = query.gt('id', after);
      if (ids) query = query.in('id', ids);
      return query.order('id', { ascending: true }).limit(PAGE_SIZE);
    }
    let { data, error } = await getPage(includeMoodScores);
    if (includeMoodScores && ['42P01', 'PGRST200', 'PGRST204'].includes(error?.code)) {
      includeMoodScores = false;
      ({ data, error } = await getPage(false));
    }
    if (error) throw error;
    return data || [];
  }

  async function catalog() {
    if (catalogue?.expires > now()) return catalogue;
    if (loading) return loading;
    loading = (async () => {
      const supplemental = await readMetadata().catch(() => new Map());
      const results = [];
      let after = null;
      for (;;) {
        const rows = await page(after);
        if (!rows.length) break;
        for (const row of rows) {
          const track = prepareTrack(row, supplemental.get(row.id), origins);
          if (track) results.push(track);
        }
        const last = rows.at(-1).id;
        if (!last || (after && last <= after)) throw new Error('Phân trang kho nhạc không hợp lệ.');
        after = last;
      }
      catalogue = { results, supplemental, expires: now() + cacheTtl };
      return catalogue;
    })().finally(() => { loading = null; });
    return loading;
  }

  async function preferences(userId, tracks, extra) {
    const user = { liked: new Set(), disliked: new Set(), heard: new Map(), dna: {}, genres: new Set(), hasDna: false };
    if (!UUID.test(userId || '')) return user;
    const queries = [
      () => database.from('user_dna_preferences').select('energy_offset,tempo_offset,vocal_preference').eq('user_id', userId).maybeSingle(),
      () => database.from('user_dna_stats').select('energy_score,genre_distribution').eq('user_id', userId).maybeSingle(),
      () => database.from('user_favorites').select('track_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(300),
      () => database.from('listening_history').select('track_id,completed,skipped').eq('user_id', userId).order('played_at', { ascending: false }).limit(100),
      () => database.from('moodflow_ai_track_feedback').select('track_id,reaction').eq('user_id', userId).order('updated_at', { ascending: false }).limit(300),
    ];
    const [dna, stats, favorites, history, feedback] = await Promise.all(queries.map(async query => {
      try { const response = await query(); return response.error ? null : response.data; } catch { return null; }
    }));
    user.hasDna = Boolean(dna || stats);
    user.dna = { ...stats, ...dna };
    for (const row of list(favorites)) user.liked.add(row.track_id);
    for (const row of list(history)) if (!user.heard.has(row.track_id)) user.heard.set(row.track_id, row);
    for (const row of list(feedback)) (row.reaction === 'dislike' ? user.disliked : user.liked).add(row.track_id);
    for (const id of list(extra?.liked)) user.liked.add(id);
    for (const id of list(extra?.disliked)) user.disliked.add(id);
    const likedGenres = tracks.filter(track => user.liked.has(track.id)).flatMap(track => track.genres);
    user.genres = new Set([...likedGenres, ...genreIds(Object.entries(stats?.genre_distribution || {})
      .filter(([, value]) => Number(value) >= 15).map(([name]) => name))]);
    return user;
  }

  async function available(track) {
    if (!verifyPlayback) return true;
    const cached = playback.get(track.audioUrl);
    if (cached?.expires > now()) return cached.available;
    if (inFlightProbes.has(track.audioUrl)) return inFlightProbes.get(track.audioUrl);
    const result = (async () => {
      let ok = false;
      try {
        const response = await fetchImpl(track.audioUrl, { method: 'GET', redirect: 'error', headers: { Range: 'bytes=0-0' }, signal: AbortSignal.timeout(1000) });
        const type = response.headers.get('content-type') || '';
        ok = response.ok && type.toLowerCase().startsWith('audio/');
        await response.body?.cancel();
      } catch { /* Unreachable audio is ineligible. */ }
      if (playback.size >= 4096) playback.delete(playback.keys().next().value);
      playback.set(track.audioUrl, { available: ok, expires: now() + (ok ? 60_000 : 8_000) });
      return ok;
    })().finally(() => inFlightProbes.delete(track.audioUrl));
    inFlightProbes.set(track.audioUrl, result);
    return result;
  }

  return {
    async recommend({ intent = {}, userId, excludedTrackIds = [], count = 3, preferences: profile, allowExactReplay = false } = {}) {
      if (!database) return { tracks: [], unavailable: true, reason: 'catalog_unavailable' };
      const limit = clamp(Math.trunc(number(count) ?? 3), 1, 100);
      const { results, supplemental } = await catalog();
      const user = await preferences(userId, results, profile);
      const rules = conditions(intent, user, excludedTrackIds, now(), allowExactReplay);
      const references = rules.references.length
        ? results.filter(track => rules.references.some(name => titleMatches(track, name))) : [];
      const reference = rules.requiresSimilar ? references.find(track=>track.originalVersion) || references.find(track=>!track.versions.size) || references[0] : null;
      const missingReference = rules.references.length > 0 && !references.length;
      if (missingReference && !rules.requestedThemes.length) return { tracks: [], unavailable: true, reason: 'reference_not_found' };
      const compare = (a, b) => Number(a.match.related) - Number(b.match.related)
        || Number(a.match.versionFallback) - Number(b.match.versionFallback) || b.score - a.score || a.track.id.localeCompare(b.track.id);
      const sorted = [];
      for (const track of results) {
        const match = rules.match(track, missingReference);
        if (match && (!reference || similarity(track, reference) > 0 || match.direct.length > 0)) {
          sorted.push(ranking(track, intent, user, rules, reference, match));
        }
      }
      sorted.sort(compare);
      const selected = [];
      const recordings = new Map();
      const possible = Math.min(sorted.length, limit + Math.max(12, Math.ceil(limit / 2)));
      const batchSize = Math.min(20, Math.max(8, limit));
      for (let index = 0; index < possible && selected.length < limit; index += batchSize) {
        const batch = sorted.slice(index, Math.min(index + batchSize, possible));
        const active = new Map((await page(null, batch.map(row => row.track.id))).map(row => [row.id, row]));
        const checked = await Promise.all(batch.map(async item => {
          const raw = active.get(item.track.id);
          const track = raw && prepareTrack(raw, supplemental.get(raw.id), origins);
          const match = track && rules.match(track, missingReference);
          return match && await available(track) ? ranking(track, intent, user, rules, reference, match) : null;
        }));
        for (const item of checked.filter(Boolean).sort(compare)) {
          const { recordingTitle, artistIds } = item.track;
          const presented = recordings.get(recordingTitle) || new Set();
          if ((!rules.requiresExact || missingReference) && artistIds.some(artist => presented.has(artist))) continue;
          for (const artist of artistIds) presented.add(artist);
          recordings.set(recordingTitle, presented);
          selected.push(item);
        }
      }
      const visible = selected.sort(compare).slice(0, limit);
      return { tracks: visible.map(surface), unavailable: visible.length === 0,
        reason: visible.length ? null : sorted.length ? 'audio_unavailable' : missingReference ? 'reference_not_found' : 'no_matching_track',
        metadata: { considered: sorted.length, catalogueSize: results.length, missingReference,
          relatedCount: visible.filter(item=>item.match.related).length,
          otherVersionCount: visible.filter(item=>item.match.versionFallback).length,
          sameEraCount: visible.filter(item=>item.match.historicalFallback).length } };
    },

    async feedback({ userId, trackId, reaction } = {}) {
      if (!database || !UUID.test(userId || '') || !UUID.test(trackId || '') || !['like', 'dislike'].includes(reaction)) {
        return { saved: false, reason: 'invalid_feedback' };
      }
      const found = await page(null, [trackId]);
      if (!found.some(row => row.id === trackId)) return { saved: false, reason: 'track_unavailable' };
      const { error } = await database.from('moodflow_ai_track_feedback').upsert({ user_id: userId, track_id: trackId,
        reaction, updated_at: new Date(now()).toISOString() }, { onConflict: 'user_id,track_id' });
      if (error && SCHEMA_MISSING.has(error.code)) return { saved: false, reason: 'migration_required' };
      if (error) throw error;
      return { saved: true };
    },
  };
}

module.exports = { createRecommendationEngine };
