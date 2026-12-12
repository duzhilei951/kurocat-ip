import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  AGENT_STATUS_TEXT_KEYS,
  formatAgentUsageMeta,
  isOpaqueSessionId,
  localizeAgentStatusText,
  resolveDisplayLabel,
} from '../src/agentCompanionLabel.ts';

// Same key derivation as AgentCompanionController.handleEvent().
const labelFor = (session, source) =>
  resolveDisplayLabel(session, source, (session || source || 'AI').trim() || 'AI');

test('agent companion label: hyphenated machine ids fall back to the client name', () => {
  // ZCode hooks (`KuroCat --hook --source ZCode`) forward `session_id` as "sess_<uuid>".
  assert.equal(isOpaqueSessionId('sess_814b715b-056c-4548-95b8-7a8442952a48'), true);
  assert.equal(labelFor('sess_814b715b-056c-4548-95b8-7a8442952a48', 'ZCode'), 'ZCode');
  assert.equal(labelFor('turn_33270549-0fbd-4bbb-8e68-aee790c4b03d', 'ZCode'), 'ZCode');
  assert.equal(labelFor('thread-1A2B3C4D-5E6F-7089-90AB-CDEF01234567', 'Claude'), 'Claude');
  assert.equal(labelFor('sess_1a2b3c4d_5e6f', 'Codex'), 'Codex');
});

test('agent companion label: ids that were already opaque stay opaque', () => {
  for (const id of [
    '',
    'dsh:abc123',
    't3:a7fb54cd',
    'opencode:ses_1a2b',
    '8f4c2d1e-7b3a-4c5d-9e6f-1a2b3c4d5e6f',
    'sess_abc123',
    'task-1234',
    't-1234',
    'thread123456',
    'conv-1a2b3c',
    'deadbeefcafef00d',
  ]) {
    assert.equal(isOpaqueSessionId(id), true, id);
    assert.equal(labelFor(id, 'Cursor'), 'Cursor', id);
  }
  assert.equal(labelFor('t3:a7fb54cd', 'Antigravity'), 'Antigravity');
  assert.equal(labelFor('opencode:default', 'OpenCode'), 'OpenCode');
  assert.equal(labelFor('cherry:studio', 'Cherry Studio'), 'Cherry Studio');
});

test('agent companion label: custom session names are still shown verbatim', () => {
  for (const name of [
    'frontend',
    'worker-1',
    'task-worker-1',
    'turn-table',
    'thread-pool',
    't-1',
    'task-1',
    'sess',
  ]) {
    assert.equal(isOpaqueSessionId(name), false, name);
    assert.equal(labelFor(name, 'ZCode'), name, name);
  }
  assert.equal(labelFor(undefined, 'ZCode'), 'ZCode');
  assert.equal(labelFor('', 'ZCode'), 'ZCode');
  assert.equal(labelFor('frontend', ''), 'frontend');
  assert.equal(labelFor('', ''), 'AI');
});

test('agent usage meta: formats currency, cost precision, cache hit %, and token totals', () => {
  assert.equal(
    formatAgentUsageMeta({
      cost: 0.0012,
      currency: 'CNY',
      inputTokens: 10_000,
      outputTokens: 800,
      cacheReadTokens: 50_000,
      cacheWriteTokens: 10_000,
    }),
    '¥0.0012 · cache 83% · 70.8k tok',
  );
  assert.equal(
    formatAgentUsageMeta(
      {
        cost: 0.045,
        currency: 'USD',
        inputTokens: 1200,
        outputTokens: 340,
        cacheReadTokens: 8000,
        cacheWriteTokens: 600,
      },
      '缓存',
    ),
    '$0.045 · 缓存 87% · 10.1k tok',
  );
  assert.equal(formatAgentUsageMeta({ cost: 0 }), '¥0');
  assert.equal(formatAgentUsageMeta({ cost: 12.345, currency: 'EUR' }), '€12.35');
  assert.equal(formatAgentUsageMeta({ inputTokens: 999_950 }), '1M tok');
  assert.equal(formatAgentUsageMeta({ cost: Number.NaN }), '');
  assert.equal(formatAgentUsageMeta({ cost: Number.POSITIVE_INFINITY }), '');
});

const loadAgentStatus = (locale) =>
  JSON.parse(readFileSync(new URL(`../locales/${locale}.json`, import.meta.url), 'utf8')).agent.status;

const translatorFor = (locale) => {
  const catalog = loadAgentStatus(locale);
  return (key, vars) => {
    const leaf = key.startsWith('agent.status.') ? catalog[key.slice('agent.status.'.length)] : undefined;
    if (leaf === undefined) return key;
    return Object.entries(vars || {}).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, String(v)), leaf);
  };
};

test('agent status text: every built-in text has a translation in every locale', () => {
  const keys = new Set(Object.values(AGENT_STATUS_TEXT_KEYS).map((k) => k.slice('agent.status.'.length)));
  keys.add('calling_tool');
  for (const locale of ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'es-ES', 'pt-BR', 'ru-RU', 'de-DE']) {
    const catalog = loadAgentStatus(locale);
    for (const key of keys) {
      assert.ok(typeof catalog[key] === 'string' && catalog[key].trim(), `${locale} missing agent.status.${key}`);
    }
  }
});

test('agent status text: localizes built-in, composite, and tool strings while preserving custom messages', () => {
  const en = translatorFor('en-US');
  assert.equal(localizeAgentStatusText('写代码中…', en), 'Writing code…');
  assert.equal(localizeAgentStatusText('思考中…', en), 'Thinking…');
  assert.equal(localizeAgentStatusText('2/5 · 写代码中…', en), '2/5 · Writing code…');
  assert.equal(localizeAgentStatusText('调用 grep…', en), 'Calling grep…');
  assert.equal(localizeAgentStatusText('Cherry · group/work 运作中', en), 'Cherry · group/work 运作中');
});
