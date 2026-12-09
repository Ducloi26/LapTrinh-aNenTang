const definitions = {
  tet_away: ['Tết xa nhà', /\b(?:tet xa nha|tet\b[^.!?]{0,40}\bkhong ve|khong ve\b[^.!?]{0,40}\btet)\b/, ['Tết xa nhà', 'Tết không về']],
  new_year_eve: ['Giao thừa', /\bgiao thua\b/, ['Giao thừa', 'Đón giao thừa']],
  tet_greeting: ['Chúc Tết', /\b(?:chuc tet|chuc mung nam moi)\b/, ['Chúc Tết', 'Chúc mừng năm mới']],
  reunion: ['Đoàn viên', /\b(?:doan vien|sum vay|sum hop)\b/, ['Đoàn viên', 'Sum vầy', 'Sum họp']],
  tet: ['nhạc Tết', /\btet\b/, ['Tết', 'Tết Nguyên Đán', 'Ngày Tết']],
  spring: ['nhạc Xuân', /\b(?:mua xuan|nhac xuan|ngay xuan|xuan sang|xuan ve|don xuan)\b/, ['Mùa xuân', 'Nhạc Xuân', 'Ngày xuân', 'Đón xuân', 'Xuân sang', 'Xuân về']],
  military_love: ['tình yêu người lính', /\b(?:tinh yeu nguoi linh|yeu bo doi|tinh linh)\b/, ['Tình yêu người lính', 'Yêu bộ đội', 'Tình lính']],
  enlistment: ['nhạc nhập ngũ', /\b(?:nhap ngu|tong quan|di nghia vu)\b/, ['Nhập ngũ', 'Tòng quân']],
  military_service: ['nghĩa vụ quân sự', /\bnghia vu quan su\b/, ['Nghĩa vụ quân sự']],
  discharge: ['xuất ngũ', /\bxuat ngu\b/, ['Xuất ngũ']],
  soldier: ['người lính', /\b(?:nguoi linh|bo doi|hanh quan)\b/, ['Người lính', 'Người chiến sĩ', 'Bộ đội', 'Hành quân']],
  waiting: ['chờ đợi người yêu', /\b(?:cho doi nguoi yeu|cho anh|cho em|doi anh|doi em)\b/, ['Chờ đợi người yêu', 'Chờ anh', 'Chờ em', 'Đợi anh', 'Đợi em']],
  long_distance: ['yêu xa', /\b(?:yeu xa|tinh yeu xa cach)\b/, ['Yêu xa', 'Tình yêu xa cách']],
  heartbreak: ['thất tình', /\b(?:that tinh|chia tay|tan vo)\b/, ['Thất tình', 'Chia tay', 'Tình tan vỡ']],
  betrayal: ['phản bội', /\b(?:phan boi|doi lua|lua doi)\b/, ['Phản bội', 'Dối lừa', 'Lừa dối']],
  homesick: ['nhớ nhà', /\b(?:nho nha|xa que|xa nha|lam xa|nho que)\b/, ['Nhớ nhà', 'Nhớ quê', 'Xa quê', 'Xa nhà']],
  parents: ['gia đình và cha mẹ', /\b(?:nho cha me|cha me|gia dinh|tinh me|thuong me|tinh cha)\b/, ['Nhớ cha mẹ', 'Cha mẹ', 'Gia đình', 'Tình mẹ', 'Tình cha']],
  wedding: ['nhạc đám cưới', /\b(?:dam cuoi|le cuoi|nhac cuoi|ngay cuoi|yeu la cuoi)\b/, ['Đám cưới', 'Lễ cưới', 'Cưới thôi', 'Ngày cưới', 'Yêu là cưới']],
  mekong: ['nhạc miền Tây', /\bmien tay\b/, ['Miền Tây', 'Đồng bằng sông Cửu Long']],
  school: ['tuổi học trò', /\b(?:tuoi hoc tro|nhac hoc tro|thoi hoc sinh)\b/, ['Tuổi học trò', 'Thời học sinh']],
  youth: ['thanh xuân', /\bthanh xuan\b/, ['Thanh xuân']],
  nostalgia: ['hoài niệm', /\b(?:hoai niem|nhac tre 8x|nhac tre 9x|nhac 8x|nhac 9x)\b/, ['Hoài niệm', 'Nhạc trẻ 8x', 'Nhạc trẻ 9x']],
  contemporary_folk: ['dân gian đương đại', /\bdan gian duong dai\b/, ['Dân gian đương đại']],
  timeless: ['nhạc trẻ bất hủ', /\b(?:nhac tre bat hu|nhac tre vang bong)\b/, ['Nhạc trẻ bất hủ', 'Nhạc trẻ vang bóng']],
};

const groups = [
  ['tet','spring','new_year_eve','tet_greeting','reunion','tet_away'],
  ['enlistment','military_service','discharge','military_love','soldier'],
  ['enlistment','military_love','waiting','long_distance','heartbreak'],
  ['tet_away','homesick','parents','reunion'],
  ['wedding','mekong','contemporary_folk'],
  ['school','youth','nostalgia','timeless'],
  ['heartbreak','betrayal','waiting','long_distance'],
];
const acronym = value => value.replace(/_/g, ' ');
const keyFor = new Map(Object.keys(definitions).map(key => [acronym(key), key]));
const nameOf = key => definitions[key]?.[0];
const keywords = value => typeof value === 'string' ? value.toLowerCase().normalize('NFC')
  .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim() : '';
const includesWords = (text, phrase) => (` ${text} `).includes(` ${phrase} `);
const normalizedAliases = Object.fromEntries(Object.entries(definitions)
  .map(([key, [label, , aliases]]) => [key, [label, ...aliases].map(keywords)]));

function requestedThemes(foldedText, original = '') {
  const source = keywords(original);
  return Object.entries(definitions)
    .filter(([key, [, pattern]]) => pattern.test(foldedText)
      // Removing Vietnamese tones also folds "cuối" to "cưới".
      && (key !== 'wedding' || includesWords(source, 'cưới') || includesWords(source, 'cuoi')))
    .map(([key]) => key);
}

function themesFromTrack(title, descriptors) {
  const titleWords = keywords(title.split(/[([]/u)[0]);
  const values = descriptors.map(keywords).filter(Boolean);
  return new Set(Object.entries(normalizedAliases).filter(([key, aliases]) =>
    (key !== 'wedding' || !includesWords(titleWords, 'đám cưới chuột'))
    && (values.some(value => aliases.some(alias => includesWords(value, alias)))
      || aliases.some(alias => includesWords(titleWords, alias)))).map(([key]) => key));
}

function matchThemes(requested, available) {
  const direct = requested.filter(tag => available.has(tag));
  const adjacent = requested.filter(tag => !available.has(tag)
    && groups.some(group => group.includes(tag) && group.some(other => available.has(other))));
  return { direct, adjacent };
}

function releaseRange(text) {
  const range = /\b((?:19|20)\d\d)\s*(?:-|den|toi)\s*((?:19|20)\d\d)\b/.exec(text);
  if (range) {
    const years = range.slice(1).map(Number).sort((a,b) => a-b);
    return years;
  }
  const decade = /\b(?:(?:thap nien|nhung nam)\s+((?:19|20)\d0)|((?:19|20)\d0)s)\b/.exec(text);
  if (decade) {
    const start = Number(decade[1] || decade[2]);
    return [start, start + 9];
  }
  const year = /\b(?:thoi|nam|nam phat hanh)\s+((?:19|20)\d\d)\b/.exec(text);
  return year ? [Number(year[1]), Number(year[1])] : [null, null];
}

const EARLY_TIKTOK_QUERY = /\b(?:tiktok|tik tok)\b[^,;.!?]{0,26}\b(?:doi dau|thoi dau|hoi dau|ngay xua|truoc day|cu)\b/;
const EARLY_TIKTOK_START = 2018;
const EARLY_TIKTOK_END = 2022;

module.exports = {
  requestedThemes, themesFromTrack, matchThemes, themeForTag: value=>keyFor.get(acronym(value)),
  themeLabel:nameOf, releaseRange, EARLY_TIKTOK_QUERY, EARLY_TIKTOK_START, EARLY_TIKTOK_END,
};
