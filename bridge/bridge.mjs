import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const IS_WIN = process.platform === 'win32';
const T3_HOME = process.env.T3CODE_HOME || path.join(HOME, '.t3');
const T3_CMD = path.join(T3_HOME, 'bin', IS_WIN ? 't3.cmd' : 't3');
const RUNTIME_FILE = path.join(T3_HOME, 'userdata', 'server-runtime.json');
const APP_DATA = process.env.APPDATA || (
  process.platform === 'darwin'
    ? path.join(HOME, 'Library', 'Application Support')
    : process.env.XDG_CONFIG_HOME || path.join(HOME, '.config')
);
const TOKEN_FILE = path.join(APP_DATA, 'kurocat-ip', 't3-token.json');
const CHERRY_LOG_DIR = path.join(APP_DATA, 'CherryStudio', 'logs');
const LOG_FILE = path.join(HERE, 'bridge.log');

const config = {
  kurocatUrl: 'http://127.0.0.1:27420/agent/event',
  pollMs: 1500,
  snapshotMs: 2000,
  maxAgeMs: 60000,
  maxBubbles: 4,
  doneDisplayMs: 5000,
  showDone: true,
  lockPort: 27429,
  cherryStudio: true,
  cherryIgnoreExternalGateway: true,
  autoType: false,
  sound: false,
  ...readJson(path.join(HERE, 'bridge.config.json'), {}),
};

const events = ['thread.run_settled', 'thread.needs_input', 'thread.input_resolved', 'pr.watch_wake'];
const cursors = new Map();
const states = new Map();
const visible = new Map(); // session -> { status, text, at, provider }
const cherryCtx = {
  active: false,
  lastModel: '',
  lastActivityAt: 0,
  filePath: null,
  offset: 0,
  partial: '',
};
let token = null;
let tokenIssuedAt = 0;
let origin = null;
let lastPollErrorAt = 0;
let lastKurocatErrorAt = 0;
let snapshotBusy = false;
let lastT3AliveAt = Date.now();
let lockServer = null;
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
  const cmd = IS_WIN ? (process.env.ComSpec || 'cmd.exe') : T3_CMD;
  const cmdArgs = IS_WIN ? ['/c', T3_CMD, ...args] : args;
  const { stdout } = await execFileAsync(cmd, cmdArgs, {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout,
    windowsHide: !visible,
  });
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

const DONE_RETIRE_MS = 12_000;
const STALE_IDLE_PRUNE_MS = 600_000;
const CHERRY_STALE_MS = 60_000;

function getDoneRetireMs(options = config) {
  const n = Number(options?.doneDisplayMs);
  return Number.isFinite(n) && n >= 0 ? n : DONE_RETIRE_MS;
}

function shouldShowDone(options = config) {
  return options?.showDone !== false;
}

function sessionKeyForState(st) {
  if (st?.session) return st.session;
  return `t3:${String(st?.id || 'unknown').slice(0, 8)}`;
}

function upsertState(threadId, patch = {}, stateMap = states) {
  let st = stateMap.get(threadId);
  if (!st) {
    st = {
      id: threadId,
      session: patch.session || `t3:${String(threadId).slice(0, 8)}`,
      sourceKind: patch.sourceKind || 't3',
      title: 'T3 thread',
      provider: 'T3',
      status: 'idle',
      lastSentStatus: null,
      lastSentAt: 0,
      doneAt: 0,
      seen: false,
      suppressDone: false,
      finishedRunId: null,
      latestRunId: null,
      pendingRunIdSync: false,
      settled: false,
      lastSeenAt: 0,
    };
    stateMap.set(threadId, st);
  }
  Object.assign(st, patch);
  return st;
}

function applySnapshotThreads(list, now = Date.now(), stateMap = states, options = config) {
  const seen = new Set();
  const showDone = shouldShowDone(options);

  for (const t of list) {
    if (!t?.threadId) continue;
    const id = t.threadId;
    seen.add(id);
    const st = stateMap.get(id);
    const rawStatus = statusFromSnapshot(t.status);
    const isSettled = Boolean(t.settled);
    const effectiveStatus = isSettled && rawStatus !== 'working' ? 'idle' : rawStatus;
    const runId = t.latestRunId || null;
    const metaPatch = {
      sourceKind: 't3',
      session: `t3:${id.slice(0, 8)}`,
      title: String(t.title || 'T3 thread').slice(0, 48),
      provider: providerName(t.providerInstanceId),
      updatedAt: t.updatedAt || new Date(now).toISOString(),
      settled: isSettled,
      lastSeenAt: now,
    };

    if (!st) {
      // On first sight, only announce active threads; do not replay old done/error/settled.
      const fresh = upsertState(id, { ...metaPatch, latestRunId: runId }, stateMap);
      if (['done', 'error', 'idle'].includes(effectiveStatus)) {
        fresh.status = 'idle';
        fresh.lastSentStatus = 'idle';
        fresh.doneAt = 0;
        fresh.suppressDone = true;
        fresh.finishedRunId = runId;
      } else {
        fresh.status = effectiveStatus;
        fresh.lastSentStatus = null;
        fresh.doneAt = 0;
        fresh.suppressDone = false;
        fresh.finishedRunId = null;
      }
      continue;
    }

    Object.assign(st, metaPatch);

    if (st.pendingRunIdSync) {
      st.pendingRunIdSync = false;
      if (runId) {
        st.latestRunId = runId;
        if (st.suppressDone && st.status === 'idle') {
          st.finishedRunId = runId;
        }
      }
    }

    if (effectiveStatus === 'working' || effectiveStatus === 'waiting') {
      st.suppressDone = false;
      st.finishedRunId = null;
      st.doneAt = 0;
      st.status = effectiveStatus;
      if (runId) st.latestRunId = runId;
      continue;
    }

    if (effectiveStatus === 'idle' || (effectiveStatus === 'done' && !showDone)) {
      st.status = 'idle';
      st.doneAt = 0;
      st.suppressDone = true;
      if (runId) {
        st.latestRunId = runId;
        st.finishedRunId = runId;
      }
      continue;
    }

    // effectiveStatus is 'done' or 'error'.
    const hasNewCompletedRun = Boolean(runId && st.finishedRunId && runId !== st.finishedRunId);
    if (st.suppressDone && !hasNewCompletedRun) {
      st.status = 'idle';
      st.doneAt = 0;
      if (runId) st.latestRunId = runId;
      continue;
    }

    if (st.status !== effectiveStatus) {
      st.suppressDone = false;
      st.finishedRunId = null;
      st.status = effectiveStatus;
      st.doneAt = now;
    }
    if (runId) st.latestRunId = runId;
  }

  for (const [id, st] of stateMap) {
    if (st.sourceKind && st.sourceKind !== 't3') continue;
    if (!seen.has(id)) {
      if (!['done', 'error'].includes(st.status)) {
        st.status = 'idle';
        st.suppressDone = true;
      }
      if (st.status === 'idle' && now - (st.lastSeenAt || 0) > STALE_IDLE_PRUNE_MS) {
        stateMap.delete(id);
      }
    }
  }
}

function retireExpired(now = Date.now(), stateMap = states, options = config) {
  const doneRetireMs = getDoneRetireMs(options);
  const showDone = shouldShowDone(options);
  for (const st of stateMap.values()) {
    if (st.status === 'done' && !showDone) {
      st.status = 'idle';
      st.doneAt = 0;
      st.suppressDone = true;
      if (st.latestRunId) st.finishedRunId = st.latestRunId;
      continue;
    }
    if ((st.status === 'done' || st.status === 'error') && st.doneAt && now - st.doneAt >= doneRetireMs) {
      st.status = 'idle';
      st.doneAt = 0;
      st.suppressDone = true;
      if (st.latestRunId) st.finishedRunId = st.latestRunId;
    }
  }
}

function buildDesiredBubbles(now = Date.now(), stateMap = states, maxBubbles = config.maxBubbles, options = config) {
  const doneRetireMs = getDoneRetireMs(options);
  const showDone = shouldShowDone(options);
  const active = [...stateMap.values()]
    .filter((s) => ['working', 'waiting', 'error', 'done'].includes(s.status))
    .filter((s) => s.status !== 'done' || showDone)
    .filter((s) => !['done', 'error'].includes(s.status) || (s.doneAt > 0 && now - s.doneAt < doneRetireMs))
    .sort((a, b) => (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || (b.eventAt || 0) - (a.eventAt || 0));

  const desired = new Map();
  if (active.length <= maxBubbles) {
    for (const st of active.slice(0, maxBubbles)) {
      const session = sessionKeyForState(st);
      desired.set(session, { st, status: st.status, text: st.title, session });
    }
  } else {
    for (const st of active.slice(0, maxBubbles - 1)) {
      const session = sessionKeyForState(st);
      desired.set(session, { st, status: st.status, text: st.title, session });
    }
    const top = active[0];
    desired.set('t3:merged', {
      st: { id: 'merged', provider: 'Multi-Agent', session: 't3:merged' },
      status: top.status,
      text: `${active.length} 个会话进行中`,
      session: 't3:merged',
    });
  }
  return desired;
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
    const now = Date.now();
    lastT3AliveAt = now;
    applySnapshotThreads(list, now, states);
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

function handleEvent(name, ev, stateMap = states, now = Date.now(), options = config) {
  const d = ev?.data || {};
  const threadId = d.threadId;
  if (!threadId) return;
  const eventTs = Date.parse(ev?.timestamp || d.occurredAt || '');
  if (Number.isFinite(eventTs) && eventTs < BRIDGE_START - 2000) return;
  const showDone = shouldShowDone(options);
  const st = upsertState(threadId, {
    sourceKind: 't3',
    session: `t3:${threadId.slice(0, 8)}`,
    title: (stateMap.get(threadId)?.title || 'T3 thread').slice(0, 48),
    lastSeenAt: now,
  }, stateMap);
  if (name === 'thread.run_settled') {
    const evRunId = d.runId || null;
    if (evRunId && st.finishedRunId && evRunId === st.finishedRunId) {
      return;
    }
    const outcome = String(d.outcome || '').toLowerCase();
    st.suppressDone = false;
    st.finishedRunId = null;
    if (outcome === 'completed' && !showDone) {
      st.status = 'idle';
      st.doneAt = 0;
      st.suppressDone = true;
      st.finishedRunId = evRunId || null;
      st.pendingRunIdSync = !evRunId;
      if (evRunId) st.latestRunId = evRunId;
    } else {
      st.status = outcome === 'completed' ? 'done' : outcome === 'failed' ? 'error' : 'idle';
      st.doneAt = (st.status === 'done' || st.status === 'error') ? now : 0;
      if (st.status === 'idle') st.suppressDone = true;
      if (evRunId) {
        st.latestRunId = evRunId;
        st.pendingRunIdSync = false;
      } else {
        st.pendingRunIdSync = true;
      }
    }
  } else if (name === 'thread.needs_input') {
    st.suppressDone = false;
    st.finishedRunId = null;
    st.status = 'waiting';
    st.doneAt = 0;
  } else if (name === 'thread.input_resolved') {
    st.suppressDone = false;
    st.finishedRunId = null;
    st.status = 'working';
    st.doneAt = 0;
  } else if (name === 'pr.watch_wake') {
    st.suppressDone = false;
    st.finishedRunId = null;
    if (d.watchEnded && !showDone) {
      st.status = 'idle';
      st.doneAt = 0;
      st.suppressDone = true;
    } else {
      st.status = d.watchEnded ? 'done' : 'working';
      st.doneAt = st.status === 'done' ? now : 0;
    }
  }
  st.eventAt = now;
  lastT3AliveAt = now;
}

function resolveCherryLatestLogFile(logDir = CHERRY_LOG_DIR) {
  try {
    if (!fs.existsSync(logDir)) return null;
    let bestPath = null;
    let bestMtime = -1;
    for (const entry of fs.readdirSync(logDir)) {
      if (!/^app\..+\.log$/i.test(entry)) continue;
      const full = path.join(logDir, entry);
      const stat = fs.statSync(full);
      if (stat.isFile() && stat.mtimeMs > bestMtime) {
        bestMtime = stat.mtimeMs;
        bestPath = full;
      }
    }
    return bestPath;
  } catch {
    return null;
  }
}

function applyCherryLogLine(rawLine, now = Date.now(), stateMap = states, ctx = cherryCtx, options = config) {
  const line = String(rawLine || '').trim();
  if (!line.startsWith('{') || !line.endsWith('}')) return false;
  let obj;
  try {
    obj = JSON.parse(line);
  } catch {
    return false;
  }
  if (!obj || typeof obj !== 'object') return false;

  const msg = String(obj.message || '');
  const mod = String(obj.module || '');
  const level = String(obj.level || '').toLowerCase();
  const key = 'cherry:studio';
  const showDone = shouldShowDone(options);
  const ignoreExternalGateway = Boolean(options?.cherryIgnoreExternalGateway);
  const hasAgentSession =
    Boolean(obj.agentSessionId)
    || String(obj.chatId || '').startsWith('agent-session:')
    || String(obj.topicId || '').startsWith('agent-session:');

  if (msg === 'Starting streaming message') {
    if (ignoreExternalGateway && !hasAgentSession) return false;
    const model = String(obj.modelId || ctx.lastModel || '').trim();
    if (model) ctx.lastModel = model;
    ctx.active = true;
    ctx.lastActivityAt = now;
    upsertState(key, {
      sourceKind: 'cherry',
      session: key,
      provider: 'Cherry Studio',
      title: model ? `Cherry · ${model}`.slice(0, 48) : 'Cherry Studio 对话中',
      status: 'working',
      doneAt: 0,
      suppressDone: false,
      finishedRunId: null,
      latestRunId: `cherry:${now}`,
      eventAt: now,
      lastSeenAt: now,
    }, stateMap);
    return true;
  }

  if (msg === 'streamText started') {
    if (ignoreExternalGateway && !hasAgentSession) return false;
    const model = String(obj.modelId || ctx.lastModel || '').trim();
    if (model) ctx.lastModel = model;
    ctx.active = true;
    ctx.lastActivityAt = now;
    upsertState(key, {
      sourceKind: 'cherry',
      session: key,
      provider: 'Cherry Studio',
      title: model ? `Cherry · ${model}`.slice(0, 48) : 'Cherry Studio 对话中',
      status: 'working',
      doneAt: 0,
      suppressDone: false,
      finishedRunId: null,
      latestRunId: obj.chatId ? String(obj.chatId) : `cherry:${now}`,
      eventAt: now,
      lastSeenAt: now,
    }, stateMap);
    return true;
  }

  if (msg === 'Message completed') {
    if (ignoreExternalGateway && !hasAgentSession) return false;
    const model = String(obj.modelId || ctx.lastModel || '').trim();
    if (model) ctx.lastModel = model;
    ctx.active = false;
    ctx.lastActivityAt = now;
    upsertState(key, {
      sourceKind: 'cherry',
      session: key,
      provider: 'Cherry Studio',
      title: model ? `Cherry · ${model}`.slice(0, 48) : 'Cherry Studio 对话完成',
      status: showDone ? 'done' : 'idle',
      doneAt: showDone ? now : 0,
      suppressDone: !showDone,
      eventAt: now,
      lastSeenAt: now,
    }, stateMap);
    return true;
  }

  if (msg === 'Aborting stream') {
    if (ignoreExternalGateway && !hasAgentSession && !ctx.active) return false;
    ctx.active = false;
    ctx.lastActivityAt = now;
    upsertState(key, {
      sourceKind: 'cherry',
      session: key,
      provider: 'Cherry Studio',
      title: 'Cherry Studio 已停止',
      status: 'idle',
      doneAt: 0,
      suppressDone: true,
      eventAt: now,
      lastSeenAt: now,
    }, stateMap);
    return true;
  }

  const logPath = String(obj.path || '');
  const isAuxiliaryEndpoint = /\/count_tokens\b/i.test(logPath);
  const isHttpError =
    msg === 'API request completed'
    && Number(obj.statusCode) >= 400
    && !isAuxiliaryEndpoint
    && ctx.active;
  const isStreamError = level === 'error' && /^(AiService|ProxyStreamService|GatewayRequest|ApiGateway)$/i.test(mod) && ctx.active;
  if (isHttpError || isStreamError) {
    ctx.active = false;
    ctx.lastActivityAt = now;
    upsertState(key, {
      sourceKind: 'cherry',
      session: key,
      provider: 'Cherry Studio',
      title: ctx.lastModel ? `Cherry · ${ctx.lastModel} 异常`.slice(0, 48) : 'Cherry Studio 请求异常',
      status: 'error',
      doneAt: now,
      suppressDone: false,
      eventAt: now,
      lastSeenAt: now,
    }, stateMap);
    return true;
  }

  return false;
}

function retireStaleCherry(now = Date.now(), stateMap = states, ctx = cherryCtx) {
  const st = stateMap.get('cherry:studio');
  if (!st || st.status !== 'working') return;
  if (ctx.lastActivityAt > 0 && now - ctx.lastActivityAt > CHERRY_STALE_MS) {
    st.status = 'idle';
    st.doneAt = 0;
    st.suppressDone = true;
    ctx.active = false;
  }
}

async function pollCherryLogs(logDir = CHERRY_LOG_DIR, stateMap = states, ctx = cherryCtx, options = config) {
  if (options?.cherryStudio === false) return;
  const latest = resolveCherryLatestLogFile(logDir);
  if (!latest) return;

  try {
    const stat = fs.statSync(latest);
    if (ctx.filePath !== latest) {
      ctx.filePath = latest;
      ctx.offset = stat.size;
      ctx.partial = '';
      return;
    }
    if (stat.size < ctx.offset) {
      ctx.offset = 0;
      ctx.partial = '';
    }
    if (stat.size <= ctx.offset) return;

    const delta = stat.size - ctx.offset;
    const buf = Buffer.allocUnsafe(delta);
    const fd = fs.openSync(latest, 'r');
    try {
      const bytesRead = fs.readSync(fd, buf, 0, delta, ctx.offset);
      ctx.offset += bytesRead;
      const chunk = ctx.partial + buf.subarray(0, bytesRead).toString('utf8');
      const lines = chunk.split(/\r?\n/);
      ctx.partial = lines.pop() ?? '';
      const now = Date.now();
      for (const line of lines) {
        applyCherryLogLine(line, now, stateMap, ctx, options);
      }
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    if (Date.now() - lastPollErrorAt > 30_000) {
      lastPollErrorAt = Date.now();
      log(`cherry log poll failed: ${err.message}`);
    }
  }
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

function petPayload(st, status, text, session = sessionKeyForState(st)) {
  return {
    kind: 'status',
    status,
    source: st.provider || 'T3',
    session,
    text,
    autoType: Boolean(config.autoType) && status === 'working',
    sound: Boolean(config.sound) && (status === 'waiting' || status === 'done' || status === 'error'),
    ttlMs: status === 'waiting' ? 600_000 : status === 'done' ? Math.max(getDoneRetireMs() + 3000, 15_000) : status === 'error' ? 18_000 : 35_000,
    ts: Date.now(),
  };
}

async function flush(now = Date.now(), stateMap = states, visibleMap = visible, sender = sendKurocat, options = config) {
  const desired = buildDesiredBubbles(now, stateMap, options?.maxBubbles ?? config.maxBubbles, options);
  retireExpired(now, stateMap, options);

  for (const [session, v] of visibleMap) {
    if (!desired.has(session)) {
      await sender({
        kind: 'status', status: 'idle', source: v.provider || 'T3', session,
        text: '', autoType: false, sound: false, ttlMs: 4000, ts: Date.now(),
      });
      visibleMap.delete(session);
    }
  }

  for (const [session, v] of desired) {
    const prev = visibleMap.get(session);
    const changed = !prev || prev.status !== v.status || prev.text !== v.text;
    const heartbeat = prev && ['working', 'waiting'].includes(v.status) && now - prev.at > 15_000;
    if (changed || heartbeat) {
      const ok = await sender(petPayload(v.st, v.status, v.text, session));
      if (ok) visibleMap.set(session, { status: v.status, text: v.text, at: now, provider: v.st.provider });
    }
  }
}

async function tick() {
  const now = Date.now();
  retireStaleCherry(now, states, cherryCtx);
  // If T3 has been unreachable for a while, clear only T3 bubbles so Cherry Studio or other sources stay live.
  if (now - lastT3AliveAt > 20_000) {
    for (const [id, st] of states) {
      if (!st.sourceKind || st.sourceKind === 't3') {
        st.status = 'idle';
        st.doneAt = 0;
        st.suppressDone = true;
      }
    }
    for (const [session, v] of [...visible.entries()]) {
      if (session.startsWith('t3:')) {
        await sendKurocat({
          kind: 'status', status: 'idle', source: v.provider || 'T3', session,
          text: '', autoType: false, sound: false, ttlMs: 3000, ts: Date.now(),
        });
        visible.delete(session);
      }
    }
  }
  await flush(now);
}

function acquireInstanceLock(port = Number(config.lockPort || 27429)) {
  if (!Number.isFinite(port) || port <= 0) return Promise.resolve(null);
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        resolve(false);
        return;
      }
      log(`lock warning: ${err.message}`);
      resolve(null);
    });
    server.listen(port, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

async function main() {
  const locked = await acquireInstanceLock();
  if (locked === false) {
    log(`another bridge instance already holds 127.0.0.1:${config.lockPort}, exiting cleanly`);
    process.exit(0);
  }
  lockServer = locked;

  log('bridge starting');
  log(`home=${HOME} t3=${T3_HOME} appdata=${APP_DATA} cherryLogDir=${CHERRY_LOG_DIR}`);
  loadOrigin();
  log(`origin=${origin}`);
  await issueToken();
  log(`token=${token ? 'ok' : 'none'}`);
  await snapshot();
  await pollCherryLogs();
  log('snapshot done');
  await tick();
  log('tick done');

  setInterval(() => { pollOnce().catch(() => {}); }, config.pollMs);
  setInterval(() => { snapshot().catch(() => {}); }, config.snapshotMs);
  if (config.cherryStudio !== false) {
    setInterval(() => { pollCherryLogs().catch(() => {}); }, 1000);
  }
  setInterval(() => { tick().catch(() => {}); }, 1000);

  const shutdown = () => {
    log('bridge stopping');
    try { lockServer?.close(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntry) {
  main().catch((err) => {
    log(`fatal: ${err.stack || err.message}`);
    process.exit(1);
  });
}

export {
  CHERRY_STALE_MS,
  DONE_RETIRE_MS,
  STALE_IDLE_PRUNE_MS,
  acquireInstanceLock,
  applyCherryLogLine,
  applySnapshotThreads,
  buildDesiredBubbles,
  flush,
  handleEvent,
  petPayload,
  pollCherryLogs,
  retireExpired,
  retireStaleCherry,
  statusFromSnapshot,
  upsertState,
};
