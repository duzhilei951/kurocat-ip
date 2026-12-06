import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const T3_HOME = process.env.T3CODE_HOME || path.join(HOME, '.t3');
const T3_CMD = path.join(T3_HOME, 'bin', 't3.cmd');
const RUNTIME_FILE = path.join(T3_HOME, 'userdata', 'server-runtime.json');
const APP_DATA = process.env.APPDATA || path.join(HOME, 'AppData', 'Roaming');
const TOKEN_FILE = path.join(APP_DATA, 'kurocat-ip', 't3-token.json');
const LOG_FILE = path.join(HERE, 'bridge.log');

const config = {
  kurocatUrl: 'http://127.0.0.1:27420/agent/event',
  pollMs: 1500,
  snapshotMs: 2000,
  maxAgeMs: 60000,
  maxBubbles: 4,
  autoType: false,
  sound: false,
  ...readJson(path.join(HERE, 'bridge.config.json'), {}),
};

const events = ['thread.run_settled', 'thread.needs_input', 'thread.input_resolved', 'pr.watch_wake'];
const cursors = new Map();
const states = new Map();
const visible = new Map(); // session -> { status, at }
let token = null;
let tokenIssuedAt = 0;
let origin = null;
let lastPollErrorAt = 0;
let lastKurocatErrorAt = 0;
let snapshotBusy = false;
let lastT3AliveAt = Date.now();
const BRIDGE_START = Date.now();

function readJson(p, fallback) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, ''));
  } catch {
    return fallback;
  }
}

function log(msg) {
  const line = `${new Date().toISOString()} ${msg}\n`;
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > 2 * 1024 * 1024) {
      fs.renameSync(LOG_FILE, `${LOG_FILE}.1`);
    }
    fs.appendFileSync(LOG_FILE, line);
  } catch {
    // Logging must never take the bridge down.
  }
}

async function execT3(args, timeout = 20000, visible = false) {
  const { stdout } = await execFileAsync(
    process.env.ComSpec || 'cmd.exe',
    ['/c', T3_CMD, ...args],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout, windowsHide: !visible },
  );
  return stdout;
}

function loadOrigin() {
  const rt = readJson(RUNTIME_FILE, null);
  if (rt && rt.origin) origin = rt.origin;
  else if (rt && rt.host && rt.port) origin = `http://${rt.host}:${rt.port}`;
  return origin;
}

async function issueToken(force = false) {
  if (!force) {
    const cached = readJson(TOKEN_FILE, null);
    if (cached?.token && Date.now() - Number(cached.issuedAt || 0) < 25 * 24 * 3600_000) {
      token = cached.token;
      tokenIssuedAt = Number(cached.issuedAt || 0);
      return token;
    }
  }
  try {
    const out = await execT3([
      'auth', 'session', 'issue',
      '--subject', 'mcp-client',
      '--scope', 'orchestration:read',
      '--ttl', '30d',
      '--token-only',
    ], 20000, true);
    const match = out.match(/eyJ[A-Za-z0-9._-]+/);
    if (!match) throw new Error('token not found in command output');
    token = match[0];
    tokenIssuedAt = Date.now();
    fs.mkdirSync(path.dirname(TOKEN_FILE), { recursive: true });
    fs.writeFileSync(TOKEN_FILE, JSON.stringify({ token, issuedAt: tokenIssuedAt }), { mode: 0o600 });
    log('issued new T3 MCP read token');
  } catch (err) {
    token = null;
    log(`token issue failed: ${err.message}`);
  }
  return token;
}

async function mcp(method, params, name) {
  if (!token) await issueToken();
  if (!token) throw new Error('no token');
  if (!origin) loadOrigin();
  if (!origin) throw new Error('T3 server runtime not found');

  const body = {
    jsonrpc: '2.0',
    id: Math.floor(Math.random() * 1e9),
    method,
    params: {
      ...params,
      _meta: {
        'io.modelcontextprotocol/protocolVersion': '2026-07-28',
        'io.modelcontextprotocol/clientCapabilities': {},
      },
    },
  };
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${token}`,
    'mcp-method': method,
    'mcp-protocol-version': '2026-07-28',
  };
  if (name) headers['mcp-name'] = name;

  const doFetch = () => fetch(`${origin}/mcp`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  let res;
  try {
    res = await doFetch();
  } catch {
    loadOrigin();
    res = await doFetch();
  }
  if (res.status === 401) {
    await issueToken(true);
    headers.authorization = `Bearer ${token}`;
    res = await doFetch();
  }
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`);
  }
  const json = await res.json();
  if (json.error) throw new Error(`${json.error.code}: ${json.error.message}`);
  return json.result;
}

async function mcpTool(name, args) {
  const result = await mcp('tools/call', { name, arguments: args }, name);
  const text = result?.content?.find((c) => c.type === 'text')?.text;
  if (!text) throw new Error(`tool ${name} returned no text`);
  return JSON.parse(text);
}

async function pollOnce() {
  if (!origin) loadOrigin();
  if (!origin) return;
  for (const name of events) {
    try {
      let cursor = cursors.get(name) ?? null;
      let guard = 0;
      while (guard++ < 3) {
        const r = await mcp('events/poll', {
          name,
          arguments: {},
          cursor,
          maxEvents: 100,
          maxAgeMs: config.maxAgeMs,
        }, name);
        cursor = r.cursor ?? cursor;
        cursors.set(name, cursor);
        for (const ev of r.events || []) handleEvent(name, ev);
        if (!r.hasMore) break;
      }
      lastT3AliveAt = Date.now();
    } catch (err) {
      loadOrigin();
      if (Date.now() - lastPollErrorAt > 30_000) {
        lastPollErrorAt = Date.now();
        log(`poll ${name} failed: ${err.message}`);
      }
    }
  }
}

const STATUS_RANK = { error: 0, waiting: 1, working: 2, done: 3, idle: 4 };

function providerName(id) {
  const s = String(id || 'T3');
  if (/claude/i.test(s)) return 'Claude';
  if (/codex/i.test(s)) return 'Codex';
  if (/antigravity/i.test(s)) return 'Antigravity';
  if (/opencode/i.test(s)) return 'OpenCode';
  if (/cursor/i.test(s)) return 'Cursor';
  if (/gemini/i.test(s)) return 'Gemini';
  if (/qoder/i.test(s)) return 'Qoder';
  if (/kiro/i.test(s)) return 'Kiro';
  if (/grok/i.test(s)) return 'Grok';
  return s.split(/[_-]/)[0] || 'T3';
}

function statusFromSnapshot(status) {
  switch (String(status || '').toLowerCase()) {
    case 'running':
    case 'starting':
    case 'preparing':
    case 'queued':
      return 'working';
    case 'waiting':
      return 'waiting';
    case 'completed':
      return 'done';
    case 'failed':
    case 'rolled_back':
      return 'error';
    case 'interrupted':
    case 'cancelled':
    case 'idle':
      return 'idle';
    default:
      return 'idle';
  }
}

function upsertState(threadId, patch = {}) {
  let st = states.get(threadId);
  if (!st) {
    st = {
      id: threadId,
      title: 'T3 thread',
      provider: 'T3',
      status: 'idle',
      lastSentStatus: null,
      lastSentAt: 0,
      doneAt: 0,
      seen: false,
    };
    states.set(threadId, st);
  }
  Object.assign(st, patch);
  return st;
}

async function snapshot() {
  if (snapshotBusy) return;
  snapshotBusy = true;
  try {
    let list = null;
    try {
      const data = await mcpTool('t3_thread_list', { allProjects: true, limit: 500 });
      list = Array.isArray(data?.threads) ? data.threads : null;
    } catch (err) {
      if (Date.now() - lastPollErrorAt > 30_000) {
        lastPollErrorAt = Date.now();
        log(`snapshot MCP failed: ${err.message}`);
      }
    }
    if (!list) {
      const out = await execT3(['thread', 'list', '--json']);
      const start = out.indexOf('[');
      if (start < 0) return;
      list = JSON.parse(out.slice(start));
    }
    lastT3AliveAt = Date.now();
    const seen = new Set();

    for (const t of list) {
      if (!t?.threadId) continue;
      const id = t.threadId;
      seen.add(id);
      const st = states.get(id);
      const status = statusFromSnapshot(t.status);
      const patch = {
        title: String(t.title || 'T3 thread').slice(0, 48),
        provider: providerName(t.providerInstanceId),
        status,
        updatedAt: t.updatedAt || new Date().toISOString(),
        latestRunId: t.latestRunId || null,
      };
      if (!st) {
        // On first sight, only announce active threads; do not replay old done/error.
        const fresh = upsertState(id, patch);
        if (['done', 'error', 'idle'].includes(status)) {
          fresh.status = 'idle';
          fresh.lastSentStatus = 'idle';
          fresh.doneAt = 0;
          fresh.suppressDone = true;
        } else {
          fresh.lastSentStatus = null;
          fresh.doneAt = 0;
          fresh.suppressDone = false;
        }
      } else if (st.status !== status) {
        if (st.suppressDone && ['done', 'error', 'idle'].includes(status)) {
          st.status = 'idle';
          continue;
        }
        const now = Date.now();
        if (['working', 'waiting'].includes(status)) st.suppressDone = false;
        st.status = status;
        if (status === 'done' || status === 'error') st.doneAt = now;
        if (status === 'idle') st.doneAt = 0;
      } else {
        Object.assign(st, patch, { status });
      }
    }

    for (const [id, st] of states) {
      if (!seen.has(id) && !['done', 'error'].includes(st.status)) {
        st.status = 'idle';
      }
    }
  } catch (err) {
    loadOrigin();
    if (Date.now() - lastPollErrorAt > 30_000) {
      lastPollErrorAt = Date.now();
      log(`snapshot failed: ${err.message}`);
    }
  } finally {
    snapshotBusy = false;
  }
}

function handleEvent(name, ev) {
  const d = ev?.data || {};
  const threadId = d.threadId;
  if (!threadId) return;
  const eventTs = Date.parse(ev?.timestamp || d.occurredAt || '');
  if (Number.isFinite(eventTs) && eventTs < BRIDGE_START - 2000) return;
  const st = upsertState(threadId, {
    title: (states.get(threadId)?.title || 'T3 thread').slice(0, 48),
  });
  st.suppressDone = false;
  const now = Date.now();
  if (name === 'thread.run_settled') {
    const outcome = String(d.outcome || '').toLowerCase();
    st.status = outcome === 'completed' ? 'done' : outcome === 'failed' ? 'error' : 'idle';
    if (st.status === 'done' || st.status === 'error') st.doneAt = now;
  } else if (name === 'thread.needs_input') {
    st.status = 'waiting';
    st.doneAt = 0;
  } else if (name === 'thread.input_resolved') {
    st.status = 'working';
    st.doneAt = 0;
  } else if (name === 'pr.watch_wake') {
    st.status = d.watchEnded ? 'done' : 'working';
    if (st.status === 'done') st.doneAt = now;
  }
  st.eventAt = now;
  lastT3AliveAt = now;
}

async function sendKurocat(payload) {
  if (process.env.BRIDGE_DEBUG) {
    log(`send ${payload.session} ${payload.status} ${String(payload.text || '').slice(0, 40)}`);
  }
  try {
    const res = await fetch(config.kurocatUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return true;
  } catch (err) {
    if (Date.now() - lastKurocatErrorAt > 60_000) {
      lastKurocatErrorAt = Date.now();
      log(`KuroCat not reachable: ${err.message}`);
    }
    return false;
  }
}

function petPayload(st, status, text, session = `t3:${st.id.slice(0, 8)}`) {
  return {
    kind: 'status',
    status,
    source: st.provider || 'T3',
    session,
    text,
    autoType: Boolean(config.autoType) && status === 'working',
    sound: Boolean(config.sound) && (status === 'waiting' || status === 'done' || status === 'error'),
    ttlMs: status === 'waiting' ? 600_000 : status === 'done' ? 30_000 : status === 'error' ? 60_000 : 35_000,
    ts: Date.now(),
  };
}

async function flush() {
  const now = Date.now();
  const active = [...states.values()]
    .filter((s) => ['working', 'waiting', 'error', 'done'].includes(s.status))
    .filter((s) => !['done', 'error'].includes(s.status) || (s.doneAt > 0 && now - s.doneAt < 12_000))
    .sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || (b.eventAt || 0) - (a.eventAt || 0));

  // Retire done/error bubbles after 12s.
  for (const st of states.values()) {
    if ((st.status === 'done' || st.status === 'error') && st.doneAt && now - st.doneAt >= 12_000) {
      st.status = 'idle';
      st.doneAt = 0;
    }
  }

  const desired = new Map();
  if (active.length <= config.maxBubbles) {
    for (const st of active.slice(0, config.maxBubbles)) {
      desired.set(`t3:${st.id.slice(0, 8)}`, { st, status: st.status, text: st.title, session: `t3:${st.id.slice(0, 8)}` });
    }
  } else {
    for (const st of active.slice(0, config.maxBubbles - 1)) {
      desired.set(`t3:${st.id.slice(0, 8)}`, { st, status: st.status, text: st.title, session: `t3:${st.id.slice(0, 8)}` });
    }
    const top = active[0];
    desired.set('t3:merged', {
      st: { id: 'merged', provider: 'T3' },
      status: top.status,
      text: `T3 · ${active.length} 个线程进行中`,
      session: 't3:merged',
    });
  }

  for (const [session, v] of visible) {
    if (!desired.has(session)) {
      await sendKurocat({
        kind: 'status', status: 'idle', source: v.provider || 'T3', session,
        text: '', autoType: false, sound: false, ttlMs: 4000, ts: Date.now(),
      });
      visible.delete(session);
    }
  }

  for (const [session, v] of desired) {
    const prev = visible.get(session);
    const changed = !prev || prev.status !== v.status;
    const heartbeat = prev && ['working', 'waiting'].includes(v.status) && now - prev.at > 15_000;
    if (changed || heartbeat) {
      const ok = await sendKurocat(petPayload(v.st, v.status, v.text, session));
      if (ok) visible.set(session, { status: v.status, at: now, provider: v.st.provider });
    }
  }
}

async function tick() {
  // If T3 has been unreachable for a while, clear bubbles so the pet does not lie.
  if (Date.now() - lastT3AliveAt > 20_000) {
    for (const [session, v] of visible) {
      await sendKurocat({
        kind: 'status', status: 'idle', source: v.provider || 'T3', session,
        text: '', autoType: false, sound: false, ttlMs: 3000, ts: Date.now(),
      });
    }
    visible.clear();
  }
  await flush();
}

async function main() {
  log('bridge starting');
  log(`home=${HOME} t3=${T3_HOME} appdata=${APP_DATA}`);
  loadOrigin();
  log(`origin=${origin}`);
  await issueToken();
  log(`token=${token ? 'ok' : 'none'}`);
  await snapshot();
  log('snapshot done');
  await tick();
  log('tick done');

  setInterval(() => { pollOnce().catch(() => {}); }, config.pollMs);
  setInterval(() => { snapshot().catch(() => {}); }, config.snapshotMs);
  setInterval(() => { tick().catch(() => {}); }, 1000);

  process.on('SIGINT', () => { log('bridge stopping'); process.exit(0); });
  process.on('SIGTERM', () => { log('bridge stopping'); process.exit(0); });
}

main().catch((err) => {
  log(`fatal: ${err.stack || err.message}`);
  process.exit(1);
});
