import assert from 'node:assert/strict';
import test from 'node:test';
import testSupport from './player/test-support.cjs';

const { loadModule } = testSupport;
const constants = loadModule('constants/moodflow.ts');
const { generateJourney } = loadModule('services/journey-generator.ts', { '@/constants/moodflow': constants });
const { parsePrompt } = loadModule('services/ai-prompt-parser.ts');
const tracks = [
  { id: 'piano', genre: 'Classical', bpm: 60, energy: 20, vocal: false },
  { id: 'ambient', genre: 'Ambient', bpm: 50, energy: 25 },
  { id: 'ballad', genre: 'Ballad', bpm: 80, energy: 40, vocal: true },
  { id: 'pop', genre: 'Pop', bpm: 95, energy: 46, vocal: true },
  { id: 'edm', genre: 'EDM', bpm: 150, energy: 90, vocal: true },
  { id: 'rock', genre: 'Rock', bpm: 120, energy: 79 },
];

function journeyFor(text, assistant = true) {
  const p = parsePrompt(text);
  return generateJourney({
    moodFrom: constants.moodById(p.mood), moodTo: constants.moodById(p.goal), activity: p.activity,
    duration: p.duration, assistantMusic: assistant ? p.music : undefined, tracks, random: () => 0,
  });
}

test('hai tâm trạng cùng 30 phút chọn các bài khác nhau từ kho', () => {
  const focus = journeyFor('Mình đang mệt vì deadline, muốn tập trung học 30 phút');
  const calm = journeyFor('Vừa chia tay người yêu, cần yên tĩnh 30 phút');
  for (const j of [focus, calm]) {
    assert.equal(j.totalMin, 30);
    assert.deepEqual(Array.from(j.stages, stage => stage.endMin), [6, 15, 24, 30]);
    assert.ok(j.stages.every(stage => stage.tracks.length === 1 && tracks.some(track => track.id === stage.tracks[0].id)));
  }
  assert.notEqual(focus.stages[0].tracks[0].id, calm.stages[0].tracks[0].id);
});

test('ưu tiên nhịp độ và bản không lời có căn cứ, giữ thứ tự gốc cho luồng thủ công', () => {
  const text = 'Mình cần nhạc không lời nhịp chậm để thư giãn 30 phút';
  const calm = journeyFor(text);
  const fast = journeyFor('Mình muốn nhạc nhịp nhanh để tập luyện 30 phút');
  assert.equal(calm.stages[0].tracks[0].id, 'piano');
  assert.match(calm.stages[0].tracks[0].reason, /Bản không lời/);
  assert.equal(calm.stages[1].tracks[0].id, 'ambient');
  assert.match(calm.stages[1].tracks[0].reason, /Chưa xác nhận/);
  assert.deepEqual(Array.from(fast.stages, stage => stage.tracks[0].bpm), [150, 120, 95, 80]);
  const manualTracks = Array.from(journeyFor(text, false).stages, stage => stage.tracks[0].id);
  assert.deepEqual([...new Set(manualTracks)], ['piano', 'ambient']);
});

test('ưu tiên nhịp độ đang yêu cầu và bỏ sở thích bị phủ định', () => {
  assert.equal(parsePrompt('Nhạc chậm làm mình buồn, giờ muốn nhạc nhanh để tập luyện').music.tempo, 'fast');
  assert.equal(parsePrompt('Mình không thích nhạc không lời, muốn nhạc nhanh').music.instrumental, false);
});
