import { TraceRecorder, type Trace } from '@/types/trace';
import { createRng } from '@/utils/random';

/* ───────────────────────── Race condition ───────────────────────── */

export type RaceOp = 'lock' | 'read' | 'add' | 'write' | 'unlock';

export interface RaceThread {
  id: string;
  pc: number;
  iteration: number;
  reg: number | null;
  blocked: boolean;
  done: boolean;
}

export interface RaceState {
  shared: number;
  lockOwner: string | null;
  threads: RaceThread[];
  lastOp: { thread: string; op: RaceOp } | null;
}

export interface RaceResult {
  trace: Trace<RaceState>;
  finalValue: number;
  expected: number;
  lostUpdates: number;
  schedule: string[];
}

export const raceProgram = (sync: boolean): RaceOp[] => (sync ? ['lock', 'read', 'add', 'write', 'unlock'] : ['read', 'add', 'write']);

/**
 * Two (or more) threads each increment a shared counter `iterations` times.
 * `schedule` optionally fixes which thread runs each micro-operation; otherwise a seeded
 * random interleaving is generated (so experiments are reproducible).
 */
export function simulateRace(opts: { threads: number; iterations: number; sync: boolean; seed: number; schedule?: number[] }): RaceResult {
  const { threads: n, iterations, sync, seed } = opts;
  if (n < 2 || n > 4) throw new Error('Use between 2 and 4 threads.');
  if (iterations < 1 || iterations > 10) throw new Error('Iterations must be 1–10.');
  const prog = raceProgram(sync);
  const rng = createRng(seed);
  const threads: RaceThread[] = Array.from({ length: n }, (_, i) => ({ id: `T${i + 1}`, pc: 0, iteration: 0, reg: null, blocked: false, done: false }));
  let shared = 0;
  let lockOwner: string | null = null;
  const rec = new TraceRecorder<RaceState>();
  const snap = (lastOp: RaceState['lastOp']): RaceState => ({ shared, lockOwner, threads: threads.map((t) => ({ ...t })), lastOp });
  rec.push({ time: 0, state: snap(null), decision: 'Start', explanation: `counter = 0. ${n} threads will each execute counter++ ${iterations} time(s). Expected final value: ${n * iterations}. counter++ is NOT one instruction: it is read → add → write.`, line: 1 });
  const schedule: string[] = [];
  let step = 0;
  let fixedIdx = 0;
  while (threads.some((t) => !t.done)) {
    if (step++ > 1000) throw new Error('Race simulation aborted.');
    threads.forEach((t) => (t.blocked = !t.done && prog[t.pc] === 'lock' && lockOwner !== null && lockOwner !== t.id));
    const runnable = threads.filter((t) => !t.done && !t.blocked);
    if (!runnable.length) throw new Error('All threads blocked — deadlock (should not happen).');
    let th: RaceThread;
    if (opts.schedule && fixedIdx < opts.schedule.length) {
      const want = threads[opts.schedule[fixedIdx++] % n];
      th = runnable.includes(want) ? want : runnable[0];
    } else th = runnable[Math.floor(rng() * runnable.length)];
    schedule.push(th.id);
    const op = prog[th.pc];
    let explanation = '';
    switch (op) {
      case 'lock':
        lockOwner = th.id;
        explanation = `${th.id} acquires the mutex. Any other thread reaching lock() now blocks.`;
        break;
      case 'read':
        th.reg = shared;
        explanation = `${th.id} reads counter (${shared}) into its private register.`;
        break;
      case 'add':
        th.reg = (th.reg ?? 0) + 1;
        explanation = `${th.id} increments its register to ${th.reg}. The shared counter is still ${shared}.`;
        break;
      case 'write': {
        const stale = th.reg !== shared + 1;
        shared = th.reg ?? 0;
        explanation = stale ? `${th.id} writes ${shared} back — but another thread changed counter in between, so that update is LOST.` : `${th.id} writes ${shared} back to counter.`;
        break;
      }
      case 'unlock':
        lockOwner = null;
        explanation = `${th.id} releases the mutex.`;
        break;
    }
    th.pc += 1;
    if (th.pc >= prog.length) {
      th.pc = 0;
      th.iteration += 1;
      th.reg = null;
      if (th.iteration >= iterations) th.done = true;
    }
    threads.forEach((t) => (t.blocked = !t.done && prog[t.pc] === 'lock' && lockOwner !== null && lockOwner !== t.id));
    rec.push({ time: step, state: snap({ thread: th.id, op }), decision: `${th.id}: ${op}`, explanation, active: [th.id, op === 'read' || op === 'write' ? 'shared' : 'reg'], line: prog.indexOf(op) + 2, vars: { counter: shared, [`${th.id}.reg`]: th.reg, lock: lockOwner ?? 'free' } });
  }
  const expected = n * iterations;
  return { trace: rec.done(), finalValue: shared, expected, lostUpdates: expected - shared, schedule };
}

/** Enumerates every interleaving of two threads each doing one unsynchronised increment. */
export function enumerateInterleavings(): { order: string; result: number }[] {
  const out: { order: string; result: number }[] = [];
  const rec = (a: number, b: number, seq: string[]) => {
    if (a === 3 && b === 3) {
      let shared = 0;
      const reg = { A: 0, B: 0 };
      const pc = { A: 0, B: 0 };
      for (const s of seq) {
        const t = s as 'A' | 'B';
        if (pc[t] === 0) reg[t] = shared;
        else if (pc[t] === 1) reg[t] += 1;
        else shared = reg[t];
        pc[t] += 1;
      }
      out.push({ order: seq.join(''), result: shared });
      return;
    }
    if (a < 3) rec(a + 1, b, [...seq, 'A']);
    if (b < 3) rec(a, b + 1, [...seq, 'B']);
  };
  rec(0, 0, []);
  return out;
}

/* ───────────────────────── Semaphores ───────────────────────── */

export interface Semaphore {
  name: string;
  value: number;
  queue: string[];
}

/** wait(S) / P(S). Returns true if the caller may proceed; false if it blocked. */
export function semWait(s: Semaphore, who: string): boolean {
  if (s.value > 0) {
    s.value -= 1;
    return true;
  }
  if (!s.queue.includes(who)) s.queue.push(who);
  return false;
}

/** signal(S) / V(S). Returns the woken thread (if any). */
export function semSignal(s: Semaphore): string | null {
  if (s.queue.length) return s.queue.shift() ?? null;
  s.value += 1;
  return null;
}

/* ───────────────────────── Producer–Consumer ───────────────────────── */

export interface PCActor {
  id: string;
  kind: 'producer' | 'consumer';
  status: 'working' | 'waiting-empty' | 'waiting-full' | 'in-cs';
  timer: number;
  count: number;
}

export interface PCState {
  tick: number;
  buffer: (number | null)[];
  inIdx: number;
  outIdx: number;
  empty: Semaphore;
  full: Semaphore;
  mutex: Semaphore;
  actors: PCActor[];
  produced: number;
  consumed: number;
}

export interface PCConfig {
  bufferSize: number;
  producers: number;
  consumers: number;
  producerPeriod: number;
  consumerPeriod: number;
  ticks: number;
}

/**
 * Bounded-buffer producer/consumer using semaphores empty (=N), full (=0) and mutex (=1).
 * Each actor works for `period` ticks between operations. The critical section (insert/remove)
 * completes within one tick, so mutex is acquired and released in the same tick.
 */
export function simulateProducerConsumer(cfg: PCConfig): Trace<PCState> {
  const { bufferSize, producers, consumers, producerPeriod, consumerPeriod, ticks } = cfg;
  if (bufferSize < 1 || bufferSize > 12) throw new Error('Buffer size must be 1–12.');
  if (producers < 1 || producers > 4 || consumers < 1 || consumers > 4) throw new Error('Use 1–4 producers and 1–4 consumers.');
  if (producerPeriod < 1 || consumerPeriod < 1 || producerPeriod > 10 || consumerPeriod > 10) throw new Error('Periods must be 1–10 ticks.');
  if (ticks < 1 || ticks > 200) throw new Error('Run length must be 1–200 ticks.');
  const st: PCState = {
    tick: 0,
    buffer: Array(bufferSize).fill(null),
    inIdx: 0,
    outIdx: 0,
    empty: { name: 'empty', value: bufferSize, queue: [] },
    full: { name: 'full', value: 0, queue: [] },
    mutex: { name: 'mutex', value: 1, queue: [] },
    actors: [
      ...Array.from({ length: producers }, (_, i): PCActor => ({ id: `P${i + 1}`, kind: 'producer', status: 'working', timer: producerPeriod + i, count: 0 })),
      ...Array.from({ length: consumers }, (_, i): PCActor => ({ id: `C${i + 1}`, kind: 'consumer', status: 'working', timer: consumerPeriod + i, count: 0 })),
    ],
    produced: 0,
    consumed: 0,
  };
  const clone = (): PCState => ({ ...st, buffer: [...st.buffer], empty: { ...st.empty, queue: [...st.empty.queue] }, full: { ...st.full, queue: [...st.full.queue] }, mutex: { ...st.mutex }, actors: st.actors.map((a) => ({ ...a })) });
  const rec = new TraceRecorder<PCState>();
  rec.push({ time: 0, state: clone(), decision: 'Initialise', explanation: `empty = ${bufferSize} (free slots), full = 0 (filled slots), mutex = 1. Producers call wait(empty) before inserting; consumers call wait(full) before removing.`, line: 1 });
  const granted = new Set<string>();
  for (let tick = 1; tick <= ticks; tick++) {
    st.tick = tick;
    const events: string[] = [];
    const active: string[] = [];
    for (const a of st.actors) {
      if (a.status === 'working') {
        a.timer -= 1;
        if (a.timer > 0) continue;
        const sem = a.kind === 'producer' ? st.empty : st.full;
        if (semWait(sem, a.id)) granted.add(a.id);
        else {
          a.status = a.kind === 'producer' ? 'waiting-empty' : 'waiting-full';
          events.push(`${a.id} calls wait(${sem.name}) but ${sem.name} = 0 → blocks.`);
          active.push(a.id);
          continue;
        }
      }
      if (granted.has(a.id)) {
        granted.delete(a.id);
        semWait(st.mutex, a.id);
        if (a.kind === 'producer') {
          st.produced += 1;
          st.buffer[st.inIdx] = st.produced;
          events.push(`${a.id} enters the critical section and inserts item #${st.produced} at slot ${st.inIdx}.`);
          st.inIdx = (st.inIdx + 1) % bufferSize;
          semSignal(st.mutex);
          const woke = semSignal(st.full);
          if (woke) {
            granted.add(woke);
            events.push(`signal(full) wakes ${woke}.`);
          }
          a.timer = producerPeriod;
        } else {
          const item = st.buffer[st.outIdx];
          st.buffer[st.outIdx] = null;
          st.consumed += 1;
          events.push(`${a.id} enters the critical section and removes item #${item} from slot ${st.outIdx}.`);
          st.outIdx = (st.outIdx + 1) % bufferSize;
          semSignal(st.mutex);
          const woke = semSignal(st.empty);
          if (woke) {
            granted.add(woke);
            events.push(`signal(empty) wakes ${woke}.`);
          }
          a.timer = consumerPeriod;
        }
        a.count += 1;
        a.status = 'working';
        active.push(a.id);
      }
    }
    // Woken actors resume next tick: mark them as "in-cs" pending
    for (const a of st.actors) if (granted.has(a.id)) a.status = 'in-cs';
    rec.push({ time: tick, state: clone(), decision: events.length ? events[0] : 'Producers/consumers working', explanation: events.length ? events.join(' ') : 'No buffer operation this tick — every thread is busy producing or consuming outside the critical section.', active, line: events.some((e) => e.includes('blocks')) ? 2 : events.length ? 4 : 1, vars: { empty: st.empty.value, full: st.full.value, mutex: st.mutex.value, produced: st.produced, consumed: st.consumed } });
  }
  return rec.done();
}

/* ───────────────────────── Dining philosophers ───────────────────────── */

export type PhilosopherStrategy = 'naive' | 'ordered' | 'atomic' | 'limit4';
export type PhilState = 'thinking' | 'hungry' | 'eating';

export interface Philosopher {
  id: number;
  state: PhilState;
  timer: number;
  holding: number[];
  meals: number;
  hungrySince: number | null;
  maxWait: number;
}

export interface DiningState {
  tick: number;
  philosophers: Philosopher[];
  forks: (number | null)[]; // fork i holder
  deadlocked: boolean;
  seated: number;
}

export const STRATEGY_INFO: Record<PhilosopherStrategy, { name: string; how: string; breaks: string | null }> = {
  naive: { name: 'Naive (left then right)', how: 'Each philosopher picks up the left fork, then waits for the right fork while holding the left.', breaks: null },
  ordered: { name: 'Resource ordering', how: 'Forks are numbered; everyone picks up the lower-numbered fork first. Philosopher 4 therefore reaches for fork 0 before fork 4.', breaks: 'Circular wait' },
  atomic: { name: 'Both-or-none', how: 'A philosopher picks up both forks in one atomic step, only when both are free.', breaks: 'Hold and wait' },
  limit4: { name: 'At most four at the table', how: 'A counting semaphore (room = 4) lets at most four philosophers try to eat at once, so at least one can always get both forks.', breaks: 'Circular wait (pigeonhole)' },
};

export function simulateDining(opts: { strategy: PhilosopherStrategy; ticks: number; seed: number; synchronizedStart: boolean; n?: number }): Trace<DiningState> {
  const n = opts.n ?? 5;
  if (opts.ticks < 1 || opts.ticks > 300) throw new Error('Ticks must be 1–300.');
  const rng = createRng(opts.seed);
  const think = () => 2 + Math.floor(rng() * 5);
  const eat = () => 2 + Math.floor(rng() * 3);
  const phil: Philosopher[] = Array.from({ length: n }, (_, i) => ({ id: i, state: opts.synchronizedStart ? 'hungry' : 'thinking', timer: opts.synchronizedStart ? 0 : think(), holding: [], meals: 0, hungrySince: opts.synchronizedStart ? 0 : null, maxWait: 0 }));
  const forks: (number | null)[] = Array(n).fill(null);
  let seated = 0;
  const seatedSet = new Set<number>();
  const rec = new TraceRecorder<DiningState>();
  const snap = (tick: number, deadlocked: boolean): DiningState => ({ tick, philosophers: phil.map((p) => ({ ...p, holding: [...p.holding] })), forks: [...forks], deadlocked, seated });
  rec.push({ time: 0, state: snap(0, false), decision: 'Start', explanation: `${n} philosophers, ${n} forks. Strategy: ${STRATEGY_INFO[opts.strategy].name}. ${STRATEGY_INFO[opts.strategy].how}`, line: 1 });
  const left = (i: number) => i;
  const right = (i: number) => (i + 1) % n;
  for (let tick = 1; tick <= opts.ticks; tick++) {
    const events: string[] = [];
    const active: string[] = [];
    for (const p of phil) {
      if (p.state === 'thinking') {
        p.timer -= 1;
        if (p.timer <= 0) {
          p.state = 'hungry';
          p.hungrySince = tick;
          events.push(`Philosopher ${p.id} becomes hungry.`);
        }
        continue;
      }
      if (p.state === 'eating') {
        p.timer -= 1;
        if (p.timer <= 0) {
          for (const f of p.holding) forks[f] = null;
          events.push(`Philosopher ${p.id} finishes eating and puts down forks ${p.holding.join(' & ')}.`);
          p.holding = [];
          p.state = 'thinking';
          p.timer = think();
          if (seatedSet.delete(p.id)) seated -= 1;
          active.push(`P${p.id}`);
        }
        continue;
      }
      // hungry
      if (p.hungrySince !== null) p.maxWait = Math.max(p.maxWait, tick - p.hungrySince);
      const L = left(p.id);
      const R = right(p.id);
      if (opts.strategy === 'limit4' && !seatedSet.has(p.id)) {
        if (seated >= n - 1) continue;
        seatedSet.add(p.id);
        seated += 1;
        events.push(`Philosopher ${p.id} is allowed to sit (room = ${n - 1 - seated} left).`);
      }
      if (opts.strategy === 'atomic') {
        if (forks[L] === null && forks[R] === null) {
          forks[L] = p.id;
          forks[R] = p.id;
          p.holding = [L, R];
          events.push(`Philosopher ${p.id} picks up BOTH forks ${L} and ${R} at once.`);
          active.push(`P${p.id}`, `F${L}`, `F${R}`);
        }
      } else {
        const order = opts.strategy === 'ordered' ? [Math.min(L, R), Math.max(L, R)] : [L, R];
        const next = order.find((f) => !p.holding.includes(f));
        if (next !== undefined && forks[next] === null) {
          forks[next] = p.id;
          p.holding.push(next);
          events.push(`Philosopher ${p.id} picks up fork ${next}${p.holding.length === 1 ? ' and reaches for the other' : ''}.`);
          active.push(`P${p.id}`, `F${next}`);
        }
      }
      if (p.holding.length === 2) {
        p.state = 'eating';
        p.timer = eat();
        p.meals += 1;
        p.hungrySince = null;
        events.push(`Philosopher ${p.id} starts eating (meal ${p.meals}).`);
      }
    }
    const deadlocked = phil.every((p) => p.state === 'hungry' && p.holding.length === 1) && forks.every((f) => f !== null);
    if (deadlocked) {
      rec.push({ time: tick, state: snap(tick, true), decision: 'DEADLOCK', explanation: 'Every philosopher holds exactly one fork and waits for the fork held by a neighbour. All four Coffman conditions hold (mutual exclusion, hold and wait, no preemption, circular wait) — nobody can ever proceed.', active: phil.map((p) => `P${p.id}`), line: 3 });
      break;
    }
    rec.push({ time: tick, state: snap(tick, false), decision: events[0] ?? 'Thinking / waiting', explanation: events.length ? events.join(' ') : 'No fork changed hands this tick.', active, line: events.some((e) => e.includes('eating')) ? 4 : 2 });
  }
  return rec.done();
}

/* ───────────────────────── Peterson's algorithm ───────────────────────── */

export interface PetersonState {
  flag: [boolean, boolean];
  turn: number;
  pc: [number, number];
  inCS: [boolean, boolean];
  entries: [number, number];
}

export const PETERSON_CODE = [
  'flag[i] = true',
  'turn = j',
  'while (flag[j] && turn == j) ; // busy wait',
  '/* critical section */',
  'flag[i] = false',
];

/** Executes Peterson's algorithm for two processes under a seeded interleaving. */
export function simulatePeterson(steps: number, seed: number): { trace: Trace<PetersonState>; violation: boolean } {
  const rng = createRng(seed);
  const st: PetersonState = { flag: [false, false], turn: 0, pc: [0, 0], inCS: [false, false], entries: [0, 0] };
  const rec = new TraceRecorder<PetersonState>();
  const snap = (): PetersonState => ({ flag: [...st.flag] as [boolean, boolean], turn: st.turn, pc: [...st.pc] as [number, number], inCS: [...st.inCS] as [boolean, boolean], entries: [...st.entries] as [number, number] });
  rec.push({ time: 0, state: snap(), decision: 'Start', explanation: 'Both processes want to enter their critical sections repeatedly. Shared variables: flag[0], flag[1], turn.', line: 1 });
  let violation = false;
  for (let s = 1; s <= steps; s++) {
    const i = rng() < 0.5 ? 0 : 1;
    const j = 1 - i;
    let ex = '';
    const line = st.pc[i] + 1;
    switch (st.pc[i]) {
      case 0:
        st.flag[i] = true;
        st.pc[i] = 1;
        ex = `P${i} sets flag[${i}] = true: "I want to enter".`;
        break;
      case 1:
        st.turn = j;
        st.pc[i] = 2;
        ex = `P${i} sets turn = ${j}: politely gives priority to P${j}.`;
        break;
      case 2:
        if (st.flag[j] && st.turn === j) ex = `P${i} checks: flag[${j}] is true and turn = ${j} → keeps waiting.`;
        else {
          st.pc[i] = 3;
          st.inCS[i] = true;
          st.entries[i] += 1;
          ex = `P${i} checks: ${!st.flag[j] ? `flag[${j}] is false` : `turn = ${i}`} → enters the critical section.`;
        }
        break;
      case 3:
        st.pc[i] = 4;
        ex = `P${i} finishes its critical section.`;
        break;
      case 4:
        st.flag[i] = false;
        st.inCS[i] = false;
        st.pc[i] = 0;
        ex = `P${i} sets flag[${i}] = false: leaves, letting P${j} in.`;
        break;
    }
    if (st.inCS[0] && st.inCS[1]) violation = true;
    rec.push({ time: s, state: snap(), decision: `P${i} line ${line}`, explanation: ex, active: [`P${i}`], line, vars: { 'flag[0]': st.flag[0], 'flag[1]': st.flag[1], turn: st.turn } });
  }
  return { trace: rec.done(), violation };
}

/* ───────────────────────── Readers–writers ───────────────────────── */

export interface RWRequest {
  id: string;
  kind: 'R' | 'W';
  arrival: number;
  duration: number;
}

export interface RWState {
  tick: number;
  active: { id: string; kind: 'R' | 'W'; left: number }[];
  waiting: string[];
  done: string[];
}

/** Readers–writers lock simulation with reader- or writer-preference. */
export function simulateReadersWriters(reqs: RWRequest[], preference: 'readers' | 'writers'): { trace: Trace<RWState>; finish: Record<string, number> } {
  const rec = new TraceRecorder<RWState>();
  const waiting: RWRequest[] = [];
  let active: { id: string; kind: 'R' | 'W'; left: number }[] = [];
  const done: string[] = [];
  const finish: Record<string, number> = {};
  const pending = [...reqs].sort((a, b) => a.arrival - b.arrival);
  let tick = 0;
  while ((pending.length || waiting.length || active.length) && tick < 500) {
    const ev: string[] = [];
    active = active.map((a) => ({ ...a, left: a.left - 1 }));
    for (const a of active.filter((x) => x.left <= 0)) {
      done.push(a.id);
      finish[a.id] = tick;
      ev.push(`${a.id} finishes.`);
    }
    active = active.filter((x) => x.left > 0);
    while (pending.length && pending[0].arrival <= tick) {
      const r = pending.shift()!;
      waiting.push(r);
      ev.push(`${r.id} (${r.kind === 'R' ? 'reader' : 'writer'}) arrives.`);
    }
    const writerActive = active.some((a) => a.kind === 'W');
    const writerWaiting = waiting.some((w) => w.kind === 'W');
    if (!writerActive) {
      if (active.length === 0 && (preference === 'writers' || !waiting.some((w) => w.kind === 'R')) && writerWaiting) {
        const w = waiting.find((x) => x.kind === 'W')!;
        waiting.splice(waiting.indexOf(w), 1);
        active.push({ id: w.id, kind: 'W', left: w.duration });
        ev.push(`${w.id} gets exclusive access.`);
      } else if (!(preference === 'writers' && writerWaiting)) {
        for (const r of waiting.filter((x) => x.kind === 'R')) {
          waiting.splice(waiting.indexOf(r), 1);
          active.push({ id: r.id, kind: 'R', left: r.duration });
          ev.push(`${r.id} starts reading (shared access).`);
        }
      }
    }
    rec.push({ time: tick, state: { tick, active: active.map((a) => ({ ...a })), waiting: waiting.map((w) => w.id), done: [...done] }, decision: ev[0] ?? 'Working', explanation: ev.length ? ev.join(' ') : 'Readers/writers continue.', active: active.map((a) => a.id) });
    tick += 1;
  }
  return { trace: rec.done(), finish };
}
