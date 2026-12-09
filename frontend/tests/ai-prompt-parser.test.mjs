import assert from 'node:assert/strict';
import test from 'node:test';
import testSupport from './player/test-support.cjs';

const { parsePrompt, QUICK_PROMPTS } = testSupport.loadModule('services/ai-prompt-parser.ts');

test('hai prompt nhanh dùng đúng danh mục và thời lượng mặc định', () => {
  const [deadline, breakup] = QUICK_PROMPTS.map(parsePrompt);
  assert.deepEqual([deadline.mood, deadline.activity, deadline.goal, deadline.duration],
    ['melancholy_chill', 'deep_work', 'deep_focus', 60]);
  assert.deepEqual([breakup.mood, breakup.activity, breakup.goal, breakup.duration],
    ['heartbreak_healing', 'meditation', 'calm_unwind', 60]);
});

test('đọc trọn thời lượng trước khi đổi sang phút', () => {
  for (const [phrase, expected] of [
    ['1,5 giờ', 90], ['1.5 gio', 90], ['một tiếng rưỡi', 90], ['nửa tiếng', 30],
    ['1 giờ 20 phút', 80], ['20 phút', 20],
  ]) {
    const result = parsePrompt('Muốn thiền ' + phrase);
    assert.equal(result.duration, expected, phrase);
    assert.ok(!result.defaults.includes('duration'));
  }
  assert.ok(parsePrompt('Muốn thiền -15 phút').defaults.includes('duration'));
});

test('phân biệt muộn với muốn, kể cả khi văn bản dùng dấu tổ hợp', () => {
  const text = 'Mình làm việc muộn nên mệt, muốn thư giãn';
  for (const input of [text, text.normalize('NFD')]) {
    const result = parsePrompt(input);
    assert.equal(result.mood, 'melancholy_chill');
    assert.equal(result.goal, 'calm_unwind');
    assert.ok(!result.defaults.includes('goal'));
  }
});

test('buồn ngủ là trạng thái, ưu tiên hoạt động người dùng muốn làm', () => {
  const result = parsePrompt('Buồn ngủ nhưng cần tập trung học 25 phút');
  assert.equal(result.mood, 'night_serenade');
  assert.equal(result.activity, 'deep_work');
  assert.equal(result.goal, 'deep_focus');
  assert.equal(result.duration, 25);
  assert.notEqual(parsePrompt('Mệt, không muốn ngủ mà muốn tập trung').activity, 'sleep');
});

test('phân biệt nhập ngũ với ngủ khi chạy trợ lý cục bộ', () => {
  for (const text of ['Sắp đi nhập ngũ', 'sap di nhap ngu', 'Sắp đi nhập ngủ']) {
    const result = parsePrompt(text);
    assert.ok(result.defaults.includes('mood'), text);
    assert.ok(result.defaults.includes('activity'), text);
  }
  assert.equal(parsePrompt('Sắp đi ngủ').activity, 'sleep');
  assert.equal(parsePrompt('Sắp nhập ngũ, muốn nghe nhạc để dễ ngủ').activity, 'sleep');
  assert.equal(parsePrompt('Lấy tinh thần').goal, 'energy_boost');
});

test('không gán tâm trạng đã bị người dùng phủ định', () => {
  const result = parsePrompt('Mình không buồn, chỉ muốn tập trung');
  assert.ok(result.defaults.includes('mood'));
  assert.equal(result.goal, 'deep_focus');
  assert.equal(parsePrompt('Không buồn nhưng mệt, cần yên tĩnh').mood, 'melancholy_chill');
});
