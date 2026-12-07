import assert from 'node:assert/strict';
import net from 'node:net';
import test from 'node:test';
import {
  CHERRY_STALE_MS,
  DONE_RETIRE_MS,
  STALE_IDLE_PRUNE_MS,
  acquireInstanceLock,
  applyCherryLogLine,
  applySnapshotThreads,
  buildDesiredBubbles,
  flush,
  handleEvent,
  retireStaleCherry,
} from '../bridge/bridge.mjs';

test('t3 bridge: completed thread retires after 12s and never resurrects on subsequent snapshots', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };

  let t = 1_000_000;
  // 1. Thread starts running.
  applySnapshotThreads(
    [{ threadId: 'aaaa1111-0000', title: 'Project A', providerInstanceId: 'antigravity', status: 'running', settled: false, latestRunId: 'run:1' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'working');

  // 2. Thread finishes.
  t += 3_000;
  applySnapshotThreads(
    [{ threadId: 'aaaa1111-0000', title: 'Project A', providerInstanceId: 'antigravity', status: 'completed', settled: false, latestRunId: 'run:1' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'done');
  assert.equal(sent.at(-1)?.ttlMs, 15_000);

  // 3. Snapshot 2s later during the 12s window must keep doneAt intact and not re-send.
  t += 2_000;
  const countBefore = sent.length;
  applySnapshotThreads(
    [{ threadId: 'aaaa1111-0000', title: 'Project A', providerInstanceId: 'antigravity', status: 'completed', settled: false, latestRunId: 'run:1' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.length, countBefore);

  // 4. After 12s from completion, flush retires bubble to idle.
  t += 10_000;
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'idle');
  assert.equal(visible.size, 0);

  // 5. Subsequent snapshots (even with updatedAt changing) MUST NOT resurrect done.
  for (let i = 0; i < 5; i++) {
    t += 2_000;
    applySnapshotThreads(
      [{
        threadId: 'aaaa1111-0000',
        title: 'Project A',
        providerInstanceId: 'antigravity',
        status: 'completed',
        settled: false,
        latestRunId: 'run:1',
        updatedAt: new Date(t).toISOString(),
      }],
      t,
      states,
    );
    await flush(t, states, visible, sender);
  }
  assert.equal(visible.size, 0);
  assert.equal(sent.filter((p) => p.status === 'done').length, 1);
});

test('t3 bridge: failed thread and settled waiting thread do not stay pinned', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };

  let t = 2_000_000;
  // Historical completed & settled-waiting threads on startup are suppressed immediately.
  applySnapshotThreads(
    [
      { threadId: 'old10000-0000', title: 'Old Done', status: 'completed', settled: true, latestRunId: 'run:1' },
      { threadId: 'old20000-0000', title: 'Old Settled Wait', status: 'waiting', settled: true, latestRunId: 'run:2' },
      { threadId: 'live3000-0000', title: 'Live Fail', status: 'running', settled: false, latestRunId: 'run:3' },
    ],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].session, 't3:live3000');

  // Fail live thread -> shows error once -> retires after 12s -> never resurrects.
  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'live3000-0000', title: 'Live Fail', status: 'failed', settled: false, latestRunId: 'run:3' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'error');

  t += DONE_RETIRE_MS;
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'idle');

  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'live3000-0000', title: 'Live Fail', status: 'failed', settled: false, latestRunId: 'run:3' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.filter((p) => p.status === 'error').length, 1);
});

test('t3 bridge: genuinely new run on an old thread announces once and retires again', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };

  let t = 3_000_000;
  applySnapshotThreads(
    [{ threadId: 'bbbb2222-0000', title: 'Project B', status: 'completed', settled: false, latestRunId: 'run:1' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.length, 0);

  // Fast <2s second run completes between snapshots -> new latestRunId 'run:2'.
  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'bbbb2222-0000', title: 'Project B', status: 'completed', settled: false, latestRunId: 'run:2' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.filter((p) => p.status === 'done').length, 1);

  t += DONE_RETIRE_MS;
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'idle');

  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'bbbb2222-0000', title: 'Project B', status: 'completed', settled: false, latestRunId: 'run:2' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.filter((p) => p.status === 'done').length, 1);
});

test('t3 bridge: run_settled event without runId syncs runId and stays retired', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };

  let t = Date.now();
  applySnapshotThreads(
    [{ threadId: 'cccc3333-0000', title: 'Project C', status: 'running', settled: false, latestRunId: 'run:1' }],
    t,
    states,
  );
  handleEvent(
    'thread.run_settled',
    { timestamp: new Date(t + 1000).toISOString(), data: { threadId: 'cccc3333-0000', outcome: 'completed' } },
    states,
    t + 1000,
  );
  await flush(t + 1000, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'done');

  // Retire before snapshot catches up.
  t += 1000 + DONE_RETIRE_MS;
  await flush(t, states, visible, sender);
  assert.equal(sent.at(-1)?.status, 'idle');

  // Snapshot now arrives with new run:2 from that settled turn — must NOT re-trigger done.
  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'cccc3333-0000', title: 'Project C', status: 'completed', settled: false, latestRunId: 'run:2' }],
    t,
    states,
  );
  await flush(t, states, visible, sender);
  assert.equal(sent.filter((p) => p.status === 'done').length, 1);
});

test('t3 bridge: merged summary updates text when active count changes and prunes stale idle states', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };

  let t = 4_000_000;
  const makeThreads = (n) =>
    Array.from({ length: n }, (_, i) => ({
      threadId: `t000000${i}-0000`,
      title: `Task ${i}`,
      status: 'running',
      settled: false,
      latestRunId: `run:${i}`,
    }));

  applySnapshotThreads(makeThreads(5), t, states);
  await flush(t, states, visible, sender);
  assert.equal(visible.get('t3:merged')?.text, '5 个会话进行中');

  t += 2_000;
  applySnapshotThreads(makeThreads(6), t, states);
  await flush(t, states, visible, sender);
  assert.equal(visible.get('t3:merged')?.text, '6 个会话进行中');
  assert.ok(sent.some((p) => p.session === 't3:merged' && p.text === '6 个会话进行中'));

  // Drop all threads from snapshot; after STALE_IDLE_PRUNE_MS they are removed from states.
  t += 2_000;
  applySnapshotThreads([], t, states);
  assert.equal(buildDesiredBubbles(t, states, 4).size, 0);
  t += STALE_IDLE_PRUNE_MS + 1_000;
  applySnapshotThreads([], t, states);
  assert.equal(states.size, 0);
});

test('t3 bridge: showDone=false suppresses done bubble and respects custom doneDisplayMs', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };
  const opts = { maxBubbles: 4, showDone: false, doneDisplayMs: 3000 };

  let t = 5_000_000;
  applySnapshotThreads(
    [{ threadId: 'dddd4444-0000', title: 'Quiet Done', status: 'running', settled: false, latestRunId: 'run:1' }],
    t,
    states,
    opts,
  );
  await flush(t, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'working');

  t += 2_000;
  applySnapshotThreads(
    [{ threadId: 'dddd4444-0000', title: 'Quiet Done', status: 'completed', settled: false, latestRunId: 'run:1' }],
    t,
    states,
    opts,
  );
  await flush(t, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'idle');
  assert.equal(sent.filter((p) => p.status === 'done').length, 0);

  // Error bubbles still alert and retire after custom doneDisplayMs (3000ms).
  applySnapshotThreads(
    [{ threadId: 'dddd4444-0000', title: 'Quiet Done', status: 'failed', settled: false, latestRunId: 'run:2' }],
    t,
    states,
    opts,
  );
  await flush(t, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'error');

  t += 3000;
  await flush(t, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'idle');
});

test('cherry studio log adapter: parses streaming lifecycle, errors, and stale watchdog cleanly', async () => {
  const states = new Map();
  const visible = new Map();
  const sent = [];
  const sender = async (payload) => {
    sent.push(payload);
    return true;
  };
  const ctx = { active: false, lastModel: '', lastActivityAt: 0 };
  const opts = { maxBubbles: 4, showDone: true, doneDisplayMs: 5000 };

  let t = 6_000_000;
  applyCherryLogLine(
    JSON.stringify({ message: 'Starting streaming message', modelId: 'deepseek-v4.1-flash', module: 'GatewayRequest' }),
    t,
    states,
    ctx,
    opts,
  );
  applyCherryLogLine(
    JSON.stringify({ chatId: 'gateway-1234', message: 'streamText started', module: 'AiService' }),
    t + 100,
    states,
    ctx,
    opts,
  );
  await flush(t + 100, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.session, 'cherry:studio');
  assert.equal(sent.at(-1)?.source, 'Cherry Studio');
  assert.equal(sent.at(-1)?.status, 'working');
  assert.equal(sent.at(-1)?.text, 'Cherry · deepseek-v4.1-flash');

  // Completion emits done, then retires after doneDisplayMs.
  applyCherryLogLine(
    JSON.stringify({ message: 'Message completed', modelId: 'deepseek-v4.1-flash', module: 'ProxyStreamService' }),
    t + 2000,
    states,
    ctx,
    opts,
  );
  await flush(t + 2000, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'done');

  await flush(t + 7000, states, visible, sender, opts);
  assert.equal(sent.at(-1)?.status, 'idle');
  assert.equal(visible.size, 0);

  // Stale stream retires automatically after CHERRY_STALE_MS.
  applyCherryLogLine(
    JSON.stringify({ chatId: 'gateway-9999', message: 'streamText started', module: 'AiService' }),
    t + 10_000,
    states,
    ctx,
    opts,
  );
  retireStaleCherry(t + 10_000 + CHERRY_STALE_MS + 1, states, ctx);
  assert.equal(states.get('cherry:studio')?.status, 'idle');

  // Auxiliary /count_tokens 403 (mid-stream or post-completion) must not flip state to error.
  applyCherryLogLine(
    JSON.stringify({ chatId: 'agent-session:abc', message: 'streamText started', module: 'AiService' }),
    t + 80_000,
    states,
    ctx,
    opts,
  );
  applyCherryLogLine(
    JSON.stringify({ message: 'API request completed', module: 'ApiGateway', path: '/v1/messages/count_tokens', statusCode: 403 }),
    t + 80_200,
    states,
    ctx,
    opts,
  );
  assert.equal(states.get('cherry:studio')?.status, 'working');
  applyCherryLogLine(
    JSON.stringify({ agentSessionId: 'abc', message: 'Message completed', modelId: 'deepseek-v4.1-flash(free)', module: 'ProxyStreamService' }),
    t + 81_000,
    states,
    ctx,
    opts,
  );
  assert.equal(states.get('cherry:studio')?.status, 'done');
  applyCherryLogLine(
    JSON.stringify({ message: 'API request completed', module: 'ApiGateway', path: '/v1/messages/count_tokens', statusCode: 403 }),
    t + 81_100,
    states,
    ctx,
    opts,
  );
  assert.equal(states.get('cherry:studio')?.status, 'done');

  // Aborting stream clears working state immediately instead of waiting CHERRY_STALE_MS.
  applyCherryLogLine(
    JSON.stringify({ chatId: 'agent-session:abc', message: 'streamText started', module: 'AiService' }),
    t + 90_000,
    states,
    ctx,
    opts,
  );
  assert.equal(states.get('cherry:studio')?.status, 'working');
  applyCherryLogLine(
    JSON.stringify({ topicId: 'agent-session:abc', message: 'Aborting stream', module: 'AiStreamManager', reason: 'user-requested' }),
    t + 90_500,
    states,
    ctx,
    opts,
  );
  assert.equal(states.get('cherry:studio')?.status, 'idle');

  // External :23333 gateway passthrough calls without agentSessionId are ignored when cherryIgnoreExternalGateway=true.
  const gwStates = new Map();
  const gwCtx = { active: false, lastModel: '', lastActivityAt: 0 };
  const gwOpts = { ...opts, cherryIgnoreExternalGateway: true };
  assert.equal(
    applyCherryLogLine(
      JSON.stringify({ message: 'Starting streaming message', modelId: 'deepseek-v4.1-flash(free)', module: 'GatewayRequest' }),
      t + 95_000,
      gwStates,
      gwCtx,
      gwOpts,
    ),
    false,
  );
  assert.equal(
    applyCherryLogLine(
      JSON.stringify({ chatId: 'gateway-111', message: 'streamText started', module: 'AiService' }),
      t + 95_100,
      gwStates,
      gwCtx,
      gwOpts,
    ),
    false,
  );
  assert.equal(gwStates.size, 0);
  assert.equal(
    applyCherryLogLine(
      JSON.stringify({ agentSessionId: 'xyz', message: 'Starting streaming message', modelId: 'deepseek-v4.1-flash(free)', module: 'GatewayRequest' }),
      t + 96_000,
      gwStates,
      gwCtx,
      gwOpts,
    ),
    true,
  );
  assert.equal(gwStates.get('cherry:studio')?.status, 'working');
});

test('bridge instance lock prevents duplicate listener on same port', async () => {
  const probe = net.createServer();
  await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const freePort = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));

  const first = await acquireInstanceLock(freePort);
  assert.ok(first);
  const second = await acquireInstanceLock(freePort);
  assert.equal(second, false);
  await new Promise((resolve) => first.close(resolve));
});
