'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {createProviderManager, DEFAULT_MODELS} = require('./provider-manager.cjs');
const {emptyIntent, validateIntent} = require('./intent-schema.cjs');

const env = {
  AI_ENABLED: 'true', AI_FREE_ONLY: 'true', AI_MAX_RETRIES: '0',
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32), CLOUDFLARE_API_TOKEN: 'cloud-test-secret',
  CLOUDFLARE_AI_FREE_PLAN: 'true', GEMINI_API_KEY: 'gemini-test-secret', GEMINI_AI_FREE_PLAN: 'true',
  GEMINI_AI_ALLOW_UNPAID_DATA: 'true', GROQ_API_KEY: 'groq-test-secret', GROQ_AI_FREE_PLAN: 'true',
};
const good = emptyIntent({intent: 'similar', reference_songs: ['Sóng Gió'], confidence: 0.9});
const input = {text: 'Nhạc kiểu hồi tết nhưng tiết tấu như Sóng Gió', userId: 'account-secret',
  rule: emptyIntent({preferred_artists: ['Jack'], confidence: 0.43})};
const response = (data, status = 200, headers) => Response.json(data, {status, headers});

function identify(url) {
  if (url.startsWith('https://api.cloudflare.com/')) return 'cloudflare';
  if (url.startsWith('https://generativelanguage.googleapis.com/')) return 'gemini';
  if (url.startsWith('https://api.groq.com/')) return 'groq';
  throw new Error('Unexpected host');
}

function resultFor(provider, intent = good, headers) {
  if (provider === 'cloudflare') return response({success: true, result: {response: intent, usage: {prompt_tokens: 31, completion_tokens: 14}}}, 200, headers);
  if (provider === 'gemini') return response({candidates: [{finishReason: 'STOP', content: {parts: [{text: JSON.stringify(intent)}]}}],
    usageMetadata: {promptTokenCount: 22, candidatesTokenCount: 19, thoughtsTokenCount: 8}}, 200, headers);
  return response({choices: [{finish_reason: 'stop', message: {content: JSON.stringify(intent)}}],
    usage: {prompt_tokens: 18, completion_tokens: 20}}, 200, headers);
}

test('structured intent validates canonical mood, ranges, unexpected fields, and content', () => {
  assert.deepEqual(validateIntent(good), good);
  assert.equal(validateIntent({...good, audio_url: 'should never exist'}), null);
  assert.equal(validateIntent({...good, current_mood: 'buồn'}), null);
  assert.equal(validateIntent({...good, bpm_min: 100, bpm_max: 64}), null);
  assert.equal(validateIntent({...good, intent: 'clarify'}), null);
  assert.equal(validateIntent({...good, response_message: 'https://example.com/song'}), null);
  assert.equal(validateIntent({...good, duration_minutes: 90}).duration_minutes, 90);
  assert.equal(validateIntent({...good, duration_minutes: 25}).duration_minutes, 25);
  assert.equal(validateIntent({...good, duration_minutes: 0}), null);
  assert.equal(validateIntent({...good, duration_minutes: 241}), null);
});

test('simple requests use the existing rule with no API calls', async () => {
  let calls = 0;
  const manager = createProviderManager({env, fetchImpl: () => { calls++; }});
  const result = await manager.analyze({...input, rule: {...input.rule, confidence: 0.93}});
  assert.equal(result.provider, 'rule_based');
  assert.equal(calls, 0);
  assert.equal(manager.status().stats.ruleBased, 1);
});

test('complex request starts at Cloudflare and sends only validated music context', async () => {
  const calls = [];
  const manager = createProviderManager({env, async fetchImpl(url, options) {
    calls.push(identify(url));
    assert.match(url, /\/ai\/run\/@cf\/google\/gemma-4-26b-a4b-it$/);
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.equal(body.response_format.type, 'json_schema');
    assert.equal(body.response_format.json_schema.additionalProperties, false);
    assert.equal(body.chat_template_kwargs.enable_thinking, false);
    assert.equal(body.max_completion_tokens, 768);
    assert.ok(body.messages[0].content.includes('phủ định'));
    const prompt = JSON.parse(body.messages[1].content);
    assert.deepEqual(prompt.current_filters.preferred_artists, ['Jack']);
    assert.equal(prompt.current_filters.response_message, undefined);
    assert.doesNotMatch(options.body, /do-not-forward|account-secret/);
    return resultFor('cloudflare');
  }});
  const result = await manager.analyze({...input, context: {preferred_artists: ['Jack'], response_message: 'do-not-forward',
    current_mood: 'night_serenade'}});
  assert.deepEqual(result, {intent: good, provider: 'cloudflare'});
  assert.deepEqual(calls, ['cloudflare']);
  assert.equal(manager.status().stats.inputTokens, 31);
});

test('Cloudflare daily quota opens its circuit, Gemini runs next, and Groq stays idle', async () => {
  let now = Date.UTC(2026, 11, 8, 10);
  const calls = [];
  const manager = createProviderManager({env, now: () => now, async fetchImpl(url, options) {
    const provider = identify(url);
    calls.push(provider);
    if (provider === 'cloudflare') return response({success: false, errors: [{code: 3036}]}, 429);
    assert.match(url, /\/gemini-3.1-flash-lite:generateContent$/);
    assert.ok(options.headers['x-goog-api-key']);
    return resultFor('gemini');
  }});
  assert.equal((await manager.analyze(input)).provider, 'gemini');
  const cloud = manager.status().providers.find(item => item.id === 'cloudflare');
  assert.equal(cloud.status, 'cooldown');
  assert.equal(cloud.cooldownUntil, Date.UTC(2026, 11, 9));
  assert.equal((await manager.analyze({...input, text: `${input.text} khác`})).provider, 'gemini');
  assert.deepEqual(calls, ['cloudflare', 'gemini', 'gemini']);
  now = Date.UTC(2026, 11, 9);
  assert.equal(manager.status().providers[0].status, 'available');
});

test('invalid Cloudflare JSON and Gemini outage fall through to Groq sequentially', async () => {
  const events = [];
  let running = 0;
  const manager = createProviderManager({env, async fetchImpl(url, options) {
    const provider = identify(url);
    running += 1;
    assert.equal(running, 1);
    events.push(provider);
    await Promise.resolve();
    running -= 1;
    if (provider === 'cloudflare') return response({success: true, result: {response: 'không phải JSON'}});
    if (provider === 'gemini') return response({error: {message: 'GEMINI_KEY private prompt do not log'}}, 503);
    const body = JSON.parse(options.body);
    assert.equal(body.model, DEFAULT_MODELS.groq);
    assert.equal(body.response_format.json_schema.strict, true);
    return resultFor(provider, good, {'x-ratelimit-remaining-requests': '19', 'x-ratelimit-reset-requests': '1m'});
  }});
  assert.equal((await manager.analyze(input)).provider, 'groq');
  assert.deepEqual(events, ['cloudflare', 'gemini', 'groq']);
  assert.equal(manager.status().providers[2].quotaRemaining, 19);
  assert.equal(manager.status().stats.errors, 2);
  assert.doesNotMatch(JSON.stringify(manager.status()), /GEMINI_KEY|private prompt|test-secret/);
});

test('when all providers fail the original typed rule is returned', async () => {
  const events = [];
  const manager = createProviderManager({env, async fetchImpl(url) {
    events.push(identify(url));
    return response({unusable: true}, 503);
  }});
  assert.deepEqual(await manager.analyze(input), {intent: input.rule, provider: 'rule_based'});
  assert.deepEqual(events, ['cloudflare', 'gemini', 'groq']);
  assert.equal(manager.status().stats.fallbacks, 3);
});

test('unconfigured keys, disabled AI, unverified free plans and unknown models cannot make calls', async () => {
  let calls = 0;
  const fetchImpl = () => { calls += 1; };
  for (const configuration of [{}, {...env, AI_ENABLED: 'false'}, {...env, AI_FREE_ONLY: 'false'},
    {...env, CLOUDFLARE_AI_FREE_PLAN: 'false', GEMINI_AI_ALLOW_UNPAID_DATA: 'false', GROQ_AI_MODEL: 'paid-mystery'}]) {
    const manager = createProviderManager({env: configuration, fetchImpl});
    assert.equal((await manager.analyze(input)).provider, 'rule_based');
  }
  assert.equal(calls, 0);
});

test('unresponsive transport is aborted and the chain retains time for later providers', async () => {
  const calls = [];
  let aborted = false;
  const manager = createProviderManager({env: {...env, AI_REQUEST_TIMEOUT_MS: '70', AI_TOTAL_TIMEOUT_MS: '300'},
    async fetchImpl(url, {signal}) {
      const name = identify(url);
      calls.push(name);
      if (name === 'cloudflare') return new Promise(() => signal.addEventListener('abort', () => { aborted = true; }));
      return resultFor(name);
    }});
  const start = Date.now();
  assert.equal((await manager.analyze(input)).provider, 'gemini');
  assert.equal(aborted, true);
  assert.deepEqual(calls, ['cloudflare', 'gemini']);
  assert.ok(Date.now() - start < 350);
});

test('retry is bounded and exponential before opening a circuit', async () => {
  const delays = [];
  const calls = [];
  const manager = createProviderManager({env: {...env, AI_MAX_RETRIES: '2'}, sleep: async delay => { delays.push(delay); },
    async fetchImpl(url) {
      const provider = identify(url);
      calls.push(provider);
      if (provider === 'cloudflare') return response({}, 500);
      return resultFor(provider);
    }});
  assert.equal((await manager.analyze(input)).provider, 'gemini');
  assert.deepEqual(calls, ['cloudflare', 'cloudflare', 'gemini']);
  assert.deepEqual(delays, [160]);
  assert.equal(manager.status().providers[0].status, 'cooldown');
});

test('intent cache is per account and bounded API budgets include retry and admin probe calls', async () => {
  const calls = [];
  const manager = createProviderManager({env: {...env, AI_MAX_REQUESTS_PER_USER_PER_DAY: '1', AI_MAX_REQUESTS_PER_DAY: '3'},
    async fetchImpl(url) {
      const name = identify(url);
      calls.push(name);
      return resultFor(name);
    }});
  assert.equal((await manager.analyze(input)).provider, 'cloudflare');
  assert.equal((await manager.analyze(input)).provider, 'cloudflare');
  assert.equal((await manager.analyze({...input, text: 'nội dung mới'})).provider, 'rule_based');
  assert.equal((await manager.analyze({...input, userId: 'another'})).provider, 'cloudflare');
  assert.equal((await manager.probe('gemini')).ok, true);
  assert.equal((await manager.probe('groq')).ok, false);
  assert.equal(manager.status().stats.cacheHits, 1);
  assert.deepEqual(calls, ['cloudflare', 'cloudflare', 'gemini']);
});

test('obvious personal material stays local and sensitive input never goes to Gemini Free', async () => {
  const calls = [];
  const manager = createProviderManager({env, async fetchImpl(url) {
    const name = identify(url);
    calls.push(name);
    return name === 'cloudflare' ? response({}, 503) : resultFor(name);
  }});
  assert.equal((await manager.analyze({...input, text: 'email me@example.com tìm nhạc'})).provider, 'rule_based');
  assert.equal((await manager.analyze({...input, text: 'Đừng gửi tôi sang AI', externalAllowed: false})).provider, 'rule_based');
  assert.equal((await manager.analyze({...input, text: 'Tìm nhạc, bệnh án vừa bị gửi.'})).provider, 'groq');
  assert.deepEqual(calls, ['cloudflare', 'groq']);
});

test('admin settings can reorder and disable network providers but retain rule fallback', async () => {
  const calls = [];
  const manager = createProviderManager({env, async fetchImpl(url) {
    const name = identify(url);
    calls.push(name);
    return resultFor(name);
  }});
  assert.deepEqual(manager.configure({order: ['groq', 'cloudflare'], enabled: {cloudflare: false}}).order,
    ['groq', 'cloudflare', 'rule_based']);
  assert.throws(() => manager.configure({enabled: {rule_based: false}}), {name: 'TypeError'});
  assert.equal((await manager.analyze(input)).provider, 'groq');
  assert.deepEqual(calls, ['groq']);
});
