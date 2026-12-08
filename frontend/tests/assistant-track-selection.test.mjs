import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { moodById, TRACK_POOL } from '../constants/moodflow.ts';
import { parsePrompt } from '../services/ai-prompt-parser.ts';

// Node's test runner needs the same module alias that Expo resolves for the app.
registerHooks({ resolve(specifier, context, next) {
  if (specifier === '@/constants/moodflow') return next(new URL('../constants/moodflow.ts', import.meta.url).href, context);
  return next(specifier, context);
} });
const { generateJourney } = await import('../services/journey-generator.ts');

function journeyFor(text, assistant = true) {
  const p = parsePrompt(text);
  return generateJourney({
    moodFrom: moodById(p.mood), moodTo: moodById(p.goal), activity: p.activity,
    duration: p.duration, assistantMusic: assistant ? p.music : undefined,
  });
}

test('hai tâm trạng cùng 20 phút chọn bài đầu và bài kết khác nhau', () => {
  const focus = journeyFor('Mình đang mệt vì deadline, muốn tập trung học 20 phút');
  const calm = journeyFor('Vừa chia tay người yêu, cần yên tĩnh 20 phút');
  for (const j of [focus, calm]) {
    assert.equal(j.totalMin, 20);
    assert.deepEqual(j.stages.map(s => s.endMin), [4, 10, 16, 20]);
    assert.ok(j.stages.every(s => s.tracks.length === 1 && TRACK_POOL[s.key].some(t => t.title === s.tracks[0].title)));
  }
  assert.notEqual(focus.stages[0].tracks[0].title, calm.stages[0].tracks[0].title);
  assert.equal(focus.stages.at(-1).tracks[0].title, 'Ánh Sáng Thuần Khiết');
  assert.equal(calm.stages.at(-1).tracks[0].title, 'Giấc Mơ Bình Yên');
});

test('ưu tiên nhịp độ và bản không lời có căn cứ, giữ thứ tự gốc cho luồng thủ công', () => {
  const text = 'Mình cần nhạc không lời nhịp chậm để thư giãn 20 phút';
  const calm = journeyFor(text);
  const fast = journeyFor('Mình muốn nhạc nhịp nhanh để tập luyện 20 phút');
  assert.equal(calm.stages.at(-1).tracks[0].title, 'Ánh Sáng Thuần Khiết');
  assert.match(calm.stages[0].tracks[0].reason, /Chưa có thông tin/);
  assert.ok(fast.stages.every(s => s.tracks[0].bpm === Math.max(...TRACK_POOL[s.key].map(t => t.bpm))));
  assert.deepEqual(journeyFor(text, false).stages.map(s => s.tracks[0].title),
    ['Chậm Lại Một Nhịp', 'Dòng Chảy Bình Yên', 'Bình Minh Rạng Rỡ', 'Ánh Sáng Thuần Khiết']);
});

test('ưu tiên nhịp độ đang yêu cầu và bỏ sở thích bị phủ định', () => {
  assert.equal(parsePrompt('Nhạc chậm làm mình buồn, giờ muốn nhạc nhanh để tập luyện').music.tempo, 'fast');
  assert.equal(parsePrompt('Mình không thích nhạc không lời, muốn nhạc nhanh').music.instrumental, false);
});
