import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DONE_RETIRE_MS,
  STALE_IDLE_PRUNE_MS,
  applySnapshotThreads,
  buildDesiredBubbles,
  flush,
  handleEvent,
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
  assert.equal(visible.get('t3:merged')?.text, 'T3 · 5 个线程进行中');

  t += 2_000;
  applySnapshotThreads(makeThreads(6), t, states);
  await flush(t, states, visible, sender);
  assert.equal(visible.get('t3:merged')?.text, 'T3 · 6 个线程进行中');
  assert.ok(sent.some((p) => p.session === 't3:merged' && p.text === 'T3 · 6 个线程进行中'));

  // Drop all threads from snapshot; after STALE_IDLE_PRUNE_MS they are removed from states.
  t += 2_000;
  applySnapshotThreads([], t, states);
  assert.equal(buildDesiredBubbles(t, states, 4).size, 0);
  t += STALE_IDLE_PRUNE_MS + 1_000;
  applySnapshotThreads([], t, states);
  assert.equal(states.size, 0);
});
