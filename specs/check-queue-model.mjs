/**
 * QueueScheduler.tla 的可执行模型检查器。
 * 对 bug / fixed 两种转移关系做有界穷举（两个文件的全部交错），
 * 打印 Safety 的反例路径。不依赖 TLC。
 *
 * 用法: node specs/check-queue-model.mjs
 */

const FILES = ['f1', 'f2'];
const NULL = null;

function init() {
  return {
    queue: [],
    active: NULL,
    runs: [],
    scheduled: false,
    releasing: false,
    phase: { f1: 'up', f2: 'up' },
    live: 0,
    nextSid: 1,
    runSid: { f1: 0, f2: 0 },
    cancelled: { f1: false, f2: false },
    killed: false,
  };
}

function clone(s) {
  return {
    queue: s.queue.slice(),
    active: s.active,
    runs: s.runs.slice(),
    scheduled: s.scheduled,
    releasing: s.releasing,
    phase: { ...s.phase },
    live: s.live,
    nextSid: s.nextSid,
    runSid: { ...s.runSid },
    cancelled: { ...s.cancelled },
    killed: s.killed,
  };
}

function notBusy(s, f) {
  return s.active !== f && !s.queue.includes(f);
}

function beginRun(s, f) {
  s.active = f;
  if (!s.runs.includes(f)) s.runs.push(f);
  s.live = s.nextSid;
  s.runSid[f] = s.nextSid;
  s.nextSid += 1;
  s.cancelled[f] = false;
  s.phase[f] = 'active';
}

function endSession(s, mode, sid) {
  if (mode === 'fixed') {
    if (sid === s.live) s.live = 0;
    return;
  }
  // bug：旧 finally 无条件 abort「当前」控制器。若活会话属于另一次运行，那次被误杀。
  if (s.live !== 0 && sid !== s.live) s.killed = true;
  s.live = 0;
}

function successors(mode, s) {
  /** @type {{ name: string, state: ReturnType<init> }[]} */
  const out = [];
  const push = (name, mutate) => {
    const n = clone(s);
    mutate(n);
    out.push({ name, state: n });
  };

  for (const f of FILES) {
    if (!notBusy(s, f) || s.phase[f] === 'done') continue;
    push(`enqueue ${f}`, (n) => {
      n.queue.push(f);
      if (mode === 'fixed') {
        if (n.active === null && n.runs.length === 0 && !n.releasing) n.scheduled = true;
      } else if (n.active === null && n.runs.length === 0 && !n.scheduled && !n.releasing) {
        n.scheduled = true;
      }
    });
  }

  if (s.scheduled && !s.releasing && s.runs.length === 0) {
    push('tick', (n) => {
      if (n.queue.length === 0) {
        n.releasing = true;
      } else {
        const f = n.queue.shift();
        beginRun(n, f);
      }
    });
  }

  if (s.releasing) {
    push('release', (n) => {
      n.releasing = false;
      if (mode === 'fixed' && n.queue.length > 0 && n.active === null && n.runs.length === 0) {
        n.scheduled = true;
      } else {
        n.scheduled = false;
      }
    });
  }

  if (s.active !== null) {
    push(`dequeue-active ${s.active}`, (n) => {
      const f = n.active;
      if (mode === 'fixed') {
        n.cancelled[f] = true;
        return;
      }
      n.active = null;
      if (n.queue.length === 0) return;
      const next = n.queue.shift();
      beginRun(n, next);
    });
  }

  for (const f of FILES) {
    if (!s.queue.includes(f)) continue;
    push(`dequeue-wait ${f}`, (n) => {
      n.queue = n.queue.filter((x) => x !== f);
    });
  }

  for (const f of s.runs) {
    push(`finish ${f}`, (n) => {
      const sid = n.runSid[f];
      const superseded = mode === 'bug' && n.live !== 0 && sid !== n.live;
      endSession(n, mode, sid);
      n.runs = n.runs.filter((x) => x !== f);
      if (mode === 'fixed' && n.cancelled[f]) n.phase[f] = 'up';
      else if (superseded) {
        // 留在 active
      } else n.phase[f] = 'done';

      if (n.active !== f) return;
      n.active = null;
      if (n.queue.length === 0) {
        n.scheduled = false;
        return;
      }
      const next = n.queue.shift();
      beginRun(n, next);
    });
  }

  return out;
}

function violations(s) {
  const problems = [];
  if (s.runs.length > 1) problems.push('Serial: 同时有多个 runTask');
  if (s.active !== null && !s.runs.includes(s.active)) {
    problems.push('ActiveIsRunning: 队首槽位没有对应的运行');
  }
  for (const f of FILES) {
    if (s.phase[f] === 'active' && !s.runs.includes(f)) {
      problems.push(`ActivePhaseOwned: ${f} 的阶段停在 active，但没有运行`);
    }
  }
  if (s.live !== 0 && !s.runs.some((f) => s.runSid[f] === s.live)) {
    problems.push('LiveSessionOwned: 活会话不属于任何正在跑的任务（被旧 finally 清掉或指错）');
  }
  if (s.killed) {
    problems.push('LiveSessionOwned: 旧会话的 finally 把更新的一次翻译 abort 了');
  }
  if (
    s.queue.length > 0 &&
    s.active === null &&
    s.runs.length === 0 &&
    !s.scheduled &&
    !s.releasing
  ) {
    problems.push('NoLostWakeup: 队列里有任务，但没有人再去领');
  }
  const seenQ = new Set();
  for (const f of s.queue) {
    if (seenQ.has(f)) problems.push('TypeOK: 队列里有重复文件');
    seenQ.add(f);
    if (f === s.active) problems.push('TypeOK: active 仍在队列里');
  }
  return problems;
}

function key(s) {
  return JSON.stringify(s);
}

function explore(mode) {
  const start = init();
  const queue = [{ state: start, trace: [] }];
  let head = 0;
  const seen = new Set([key(start)]);
  let states = 0;
  let edges = 0;
  /** @type {{ problems: string[], trace: string[], state: ReturnType<init> } | null} */
  let first = null;
  const kinds = new Set();

  while (head < queue.length) {
    const cur = queue[head++];
    states += 1;
    const problems = violations(cur.state);
    for (const p of problems) kinds.add(p.split(':')[0]);
    if (problems.length && !first) {
      first = { problems, trace: cur.trace, state: cur.state };
    }
    for (const step of successors(mode, cur.state)) {
      edges += 1;
      // 会话号单调，取消后可以再次入队。截断到 5 次启动，覆盖「旧 finally 误杀下一次」。
      if (step.state.nextSid > 5) continue;
      const k = key(step.state);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ state: step.state, trace: cur.trace.concat(step.name) });
    }
  }

  return { states, edges, first, kinds: [...kinds] };
}

function checkLineAndAsr() {
  const lineMoves = {
    pending: ['streaming', 'missing'],
    streaming: ['completed', 'pending', 'missing'],
    missing: ['streaming', 'completed', 'missing'],
    completed: ['completed'],
  };
  function asrMoves(asr, busy) {
    const out = [];
    if (asr === 'none') out.push({ asr: 'submitted', busy: true });
    if (asr === 'submitted' && busy) out.push({ asr: 'ready', busy });
    if (asr === 'ready') out.push({ asr: 'committed', busy: false });
    if (busy) out.push({ asr: 'failed', busy: false });
    if (asr === 'failed') out.push({ asr: 'submitted', busy: true });
    if (asr === 'submitted' || asr === 'ready' || asr === 'failed') out.push({ asr, busy });
    return out;
  }

  const start = { line: 'pending', asr: 'none', busy: false };
  const queue = [start];
  const seen = new Set(['pending|none|0']);
  let head = 0;
  let bad = 0;
  while (head < queue.length) {
    const s = queue[head++];
    if (s.asr === 'failed' && s.busy) bad += 1;
    if (s.busy && s.asr !== 'submitted' && s.asr !== 'ready') bad += 1;
    for (const line of lineMoves[s.line]) {
      if (s.line === 'completed' && line !== 'completed') bad += 1;
      const k = `${line}|${s.asr}|${s.busy ? 1 : 0}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push({ line, asr: s.asr, busy: s.busy });
      }
    }
    for (const a of asrMoves(s.asr, s.busy)) {
      const k = `${s.line}|${a.asr}|${a.busy ? 1 : 0}`;
      if (!seen.has(k)) {
        seen.add(k);
        queue.push({ line: s.line, asr: a.asr, busy: a.busy });
      }
    }
  }
  return { states: seen.size, bad };
}

const bug = explore('bug');
const fixed = explore('fixed');
const line = checkLineAndAsr();

console.log('bug   states', bug.states, 'edges', bug.edges);
console.log('bug   violated', bug.kinds.join(', ') || '(none)');
if (bug.first) {
  console.log('bug   trace ', bug.first.trace.join(' → '));
  console.log('bug   problems', bug.first.problems.join(' | '));
}
console.log('fixed states', fixed.states, 'edges', fixed.edges);
console.log('fixed violated', fixed.kinds.join(', ') || '(none)');
if (fixed.first) {
  console.log('fixed trace ', fixed.first.trace.join(' → '));
  console.log('fixed problems', fixed.first.problems.join(' | '));
}
console.log('line/asr sample states', line.states, 'bad', line.bad);

if (!bug.first) {
  console.error('expected the buggy model to violate Safety');
  process.exit(1);
}
if (fixed.first || line.bad !== 0) {
  console.error('fixed model or line/asr model violated Safety');
  process.exit(1);
}
