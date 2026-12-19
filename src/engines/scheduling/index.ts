import { TraceRecorder, type Trace, type Validation } from '@/types/trace';
import { avg, fmt, sum } from '@/utils/format';

/**
 * CPU scheduling engine.
 *
 * Conventions (documented in docs/ALGORITHMS.md):
 *  - Time is discrete (integer units). The simulation advances one unit at a time.
 *  - Lower priority number = higher priority.
 *  - Ties are broken by arrival time, then by input order.
 *  - Processes that arrive at time t are admitted to the ready queue BEFORE a process
 *    preempted at time t is put back (standard Round Robin convention).
 *  - A context switch is counted whenever the dispatcher loads a process different from
 *    the one that last used the CPU (the very first dispatch is not counted). The optional
 *    overhead is CPU time spent in the dispatcher and is not useful work.
 *  - CPU utilisation = useful execution time / (last completion − first arrival).
 *  - Multilevel Queue: level 0 = system (RR, q), level 1 = interactive (RR, q), level 2 = batch (FCFS).
 *    Higher levels (smaller numbers) always preempt lower ones.
 *  - MLFQ: three levels — Q0 RR(q), Q1 RR(2q), Q2 FCFS. New processes enter Q0. A process that uses its
 *    full quantum is demoted. A process preempted by a higher-level arrival keeps its level.
 */

export type SchedulingAlgorithm = 'FCFS' | 'SJF' | 'SRTF' | 'RR' | 'PRIO_P' | 'PRIO_NP' | 'HRRN' | 'MLQ' | 'MLFQ';

export const ALGORITHMS: { id: SchedulingAlgorithm; name: string; short: string; preemptive: boolean; usesQuantum: boolean; usesPriority: boolean; usesQueue: boolean }[] = [
  { id: 'FCFS', name: 'First Come First Serve', short: 'FCFS', preemptive: false, usesQuantum: false, usesPriority: false, usesQueue: false },
  { id: 'SJF', name: 'Shortest Job First', short: 'SJF', preemptive: false, usesQuantum: false, usesPriority: false, usesQueue: false },
  { id: 'SRTF', name: 'Shortest Remaining Time First', short: 'SRTF', preemptive: true, usesQuantum: false, usesPriority: false, usesQueue: false },
  { id: 'RR', name: 'Round Robin', short: 'RR', preemptive: true, usesQuantum: true, usesPriority: false, usesQueue: false },
  { id: 'PRIO_P', name: 'Priority (Preemptive)', short: 'Prio-P', preemptive: true, usesQuantum: false, usesPriority: true, usesQueue: false },
  { id: 'PRIO_NP', name: 'Priority (Non-Preemptive)', short: 'Prio-NP', preemptive: false, usesQuantum: false, usesPriority: true, usesQueue: false },
  { id: 'HRRN', name: 'Highest Response Ratio Next', short: 'HRRN', preemptive: false, usesQuantum: false, usesPriority: false, usesQueue: false },
  { id: 'MLQ', name: 'Multilevel Queue', short: 'MLQ', preemptive: true, usesQuantum: true, usesPriority: false, usesQueue: true },
  { id: 'MLFQ', name: 'Multilevel Feedback Queue', short: 'MLFQ', preemptive: true, usesQuantum: true, usesPriority: false, usesQueue: false },
];

export const algorithmName = (a: SchedulingAlgorithm): string => ALGORITHMS.find((x) => x.id === a)?.name ?? a;

export interface Proc {
  id: string;
  arrival: number;
  burst: number;
  priority: number;
  /** Queue level for Multilevel Queue (0 = system, 1 = interactive, 2 = batch) */
  queue: number;
}

export interface SchedOptions {
  quantum: number;
  contextSwitch: number;
}

export interface Segment {
  /** process id, 'IDLE' or 'CS' (context switch) */
  pid: string;
  start: number;
  end: number;
  reason: string;
  queueLevel?: number;
}

export interface ProcResult extends Proc {
  completion: number;
  turnaround: number;
  waiting: number;
  response: number;
  firstStart: number;
}

export interface SchedMetrics {
  avgWaiting: number;
  avgTurnaround: number;
  avgResponse: number;
  cpuUtilization: number;
  throughput: number;
  contextSwitches: number;
  makespan: number;
  busyTime: number;
  span: number;
  firstArrival: number;
}

export interface SchedState {
  time: number;
  running: string | null;
  ready: string[];
  /** For MLQ / MLFQ: contents of each queue level */
  queues: string[][] | null;
  remaining: Record<string, number>;
  completed: string[];
  notArrived: string[];
  segments: Segment[];
  inContextSwitch: boolean;
}

export interface SchedResult {
  algorithm: SchedulingAlgorithm;
  segments: Segment[];
  results: ProcResult[];
  metrics: SchedMetrics;
  trace: Trace<SchedState>;
}

export const LIMITS = { maxProcesses: 15, maxBurst: 50, maxArrival: 100, maxPriority: 20, maxQuantum: 20, maxContextSwitch: 5 };

export function validateProcesses(procs: Proc[], opts: SchedOptions, algorithm?: SchedulingAlgorithm): Validation {
  const errors: string[] = [];
  if (procs.length === 0) errors.push('Add at least one process.');
  if (procs.length > LIMITS.maxProcesses) errors.push(`At most ${LIMITS.maxProcesses} processes are supported.`);
  const ids = new Set<string>();
  for (const p of procs) {
    if (!p.id.trim()) errors.push('Every process needs an ID.');
    if (ids.has(p.id)) errors.push(`Duplicate process ID "${p.id}".`);
    ids.add(p.id);
    if (!Number.isInteger(p.arrival) || p.arrival < 0 || p.arrival > LIMITS.maxArrival) errors.push(`${p.id}: arrival time must be a whole number between 0 and ${LIMITS.maxArrival}.`);
    if (!Number.isInteger(p.burst) || p.burst < 1 || p.burst > LIMITS.maxBurst) errors.push(`${p.id}: burst time must be a whole number between 1 and ${LIMITS.maxBurst}.`);
    if (!Number.isInteger(p.priority) || p.priority < 0 || p.priority > LIMITS.maxPriority) errors.push(`${p.id}: priority must be a whole number between 0 and ${LIMITS.maxPriority}.`);
    if (!Number.isInteger(p.queue) || p.queue < 0 || p.queue > 2) errors.push(`${p.id}: queue level must be 0, 1 or 2.`);
  }
  const needsQ = !algorithm || ALGORITHMS.find((a) => a.id === algorithm)?.usesQuantum;
  if (needsQ && (!Number.isInteger(opts.quantum) || opts.quantum < 1 || opts.quantum > LIMITS.maxQuantum)) errors.push(`Time quantum must be a whole number between 1 and ${LIMITS.maxQuantum}.`);
  if (!Number.isInteger(opts.contextSwitch) || opts.contextSwitch < 0 || opts.contextSwitch > LIMITS.maxContextSwitch) errors.push(`Context switch overhead must be between 0 and ${LIMITS.maxContextSwitch}.`);
  return errors.length ? { ok: false, errors } : { ok: true };
}

interface Live {
  p: Proc;
  idx: number;
  remaining: number;
  firstStart: number;
  completion: number;
  level: number;
}

export function runScheduler(algorithm: SchedulingAlgorithm, procs: Proc[], opts: SchedOptions): SchedResult {
  const v = validateProcesses(procs, opts, algorithm);
  if (!v.ok) throw new Error(v.errors.join(' '));

  const live: Live[] = procs.map((p, idx) => ({ p, idx, remaining: p.burst, firstStart: -1, completion: -1, level: algorithm === 'MLQ' ? p.queue : 0 }));
  const levels = algorithm === 'MLQ' || algorithm === 'MLFQ' ? 3 : 1;
  const queues: Live[][] = Array.from({ length: levels }, () => []);
  const admitted = new Set<string>();
  const segments: Segment[] = [];
  const rec = new TraceRecorder<SchedState>(4000);
  const q = opts.quantum;
  const quantumFor = (level: number): number => {
    if (algorithm === 'RR') return q;
    if (algorithm === 'MLQ') return level <= 1 ? q : Infinity;
    if (algorithm === 'MLFQ') return level === 0 ? q : level === 1 ? 2 * q : Infinity;
    return Infinity;
  };

  let t = 0;
  let running: Live | null = null;
  let lastRun: Live | null = null;
  let quantumUsed = 0;
  let contextSwitches = 0;
  let completedCount = 0;
  const completedOrder: string[] = [];
  const maxTime = sum(procs.map((p) => p.burst)) + Math.max(...procs.map((p) => p.arrival)) + procs.length * 60 * (opts.contextSwitch + 1) + 10;

  const allReady = (): Live[] => queues.flat();
  const snapshot = (inCS = false): SchedState => ({
    time: t,
    running: running?.p.id ?? null,
    ready: allReady().map((l) => l.p.id),
    queues: levels > 1 ? queues.map((qq) => qq.map((l) => l.p.id)) : null,
    remaining: Object.fromEntries(live.map((l) => [l.p.id, l.remaining])),
    completed: [...completedOrder],
    notArrived: live.filter((l) => !admitted.has(l.p.id)).map((l) => l.p.id),
    segments: segments.map((s) => ({ ...s })),
    inContextSwitch: inCS,
  });

  const admit = (): string[] => {
    const arriving = live
      .filter((l) => !admitted.has(l.p.id) && l.p.arrival <= t)
      .sort((a, b) => a.p.arrival - b.p.arrival || a.idx - b.idx);
    for (const l of arriving) {
      admitted.add(l.p.id);
      queues[l.level].push(l);
    }
    return arriving.map((l) => l.p.id);
  };

  const tieBreak = (a: Live, b: Live): number => a.p.arrival - b.p.arrival || a.idx - b.idx;

  const removeFromQueues = (l: Live) => {
    for (const qq of queues) {
      const i = qq.indexOf(l);
      if (i >= 0) qq.splice(i, 1);
    }
  };

  const highestNonEmpty = (): number => queues.findIndex((qq) => qq.length > 0);

  /** Picks the next process according to the algorithm. Returns [process, reason]. */
  const select = (): [Live, string] | null => {
    const ready = allReady();
    if (!ready.length) return null;
    const list = (ls: Live[], f: (l: Live) => string) => ls.map(f).join(', ');
    switch (algorithm) {
      case 'FCFS': {
        const c = queues[0][0];
        return [c, `FCFS picks the process at the head of the ready queue: ${c.p.id} (arrived at t=${c.p.arrival}).`];
      }
      case 'RR': {
        const c = queues[0][0];
        return [c, `Round Robin dispatches the head of the circular ready queue: ${c.p.id}. It may run for at most q=${q} units.`];
      }
      case 'SJF': {
        const c = [...ready].sort((a, b) => a.p.burst - b.p.burst || tieBreak(a, b))[0];
        return [c, `SJF compares burst times of ready processes [${list(ready, (l) => `${l.p.id}:${l.p.burst}`)}] and picks ${c.p.id} with the shortest burst (${c.p.burst}).`];
      }
      case 'SRTF': {
        const c = [...ready].sort((a, b) => a.remaining - b.remaining || tieBreak(a, b))[0];
        return [c, `SRTF compares remaining times [${list(ready, (l) => `${l.p.id}:${l.remaining}`)}] and picks ${c.p.id} (remaining ${c.remaining}).`];
      }
      case 'PRIO_P':
      case 'PRIO_NP': {
        const c = [...ready].sort((a, b) => a.p.priority - b.p.priority || tieBreak(a, b))[0];
        return [c, `Priority scheduling compares priorities [${list(ready, (l) => `${l.p.id}:${l.p.priority}`)}] (lower number = higher priority) and picks ${c.p.id} (priority ${c.p.priority}).`];
      }
      case 'HRRN': {
        const rr = (l: Live) => (t - l.p.arrival + l.p.burst) / l.p.burst;
        const c = [...ready].sort((a, b) => rr(b) - rr(a) || tieBreak(a, b))[0];
        return [c, `HRRN computes response ratio (W + B) / B: [${list(ready, (l) => `${l.p.id}: (${t - l.p.arrival}+${l.p.burst})/${l.p.burst}=${fmt(rr(l))}`)}] and picks ${c.p.id} with the highest ratio.`];
      }
      case 'MLQ':
      case 'MLFQ': {
        const lvl = highestNonEmpty();
        const c = queues[lvl][0];
        const names = algorithm === 'MLQ' ? ['system (RR)', 'interactive (RR)', 'batch (FCFS)'] : [`Q0 (RR q=${q})`, `Q1 (RR q=${2 * q})`, 'Q2 (FCFS)'];
        return [c, `${algorithm} serves the highest non-empty queue, ${names[lvl]}, and dispatches its head ${c.p.id}.`];
      }
    }
  };

  /** Should the running process be preempted at the current time? Returns a reason or null. */
  const preemptReason = (cur: Live): string | null => {
    const ready = allReady();
    switch (algorithm) {
      case 'RR':
        return quantumUsed >= q ? `${cur.p.id} used its full time quantum (${q}); it is moved to the tail of the ready queue.` : null;
      case 'SRTF': {
        const better = ready.filter((l) => l.remaining < cur.remaining).sort((a, b) => a.remaining - b.remaining || tieBreak(a, b))[0];
        return better ? `${better.p.id} has a shorter remaining time (${better.remaining}) than running ${cur.p.id} (${cur.remaining}) — preempt.` : null;
      }
      case 'PRIO_P': {
        const better = ready.filter((l) => l.p.priority < cur.p.priority).sort((a, b) => a.p.priority - b.p.priority || tieBreak(a, b))[0];
        return better ? `${better.p.id} has a higher priority (${better.p.priority}) than running ${cur.p.id} (${cur.p.priority}) — preempt.` : null;
      }
      case 'MLQ':
      case 'MLFQ': {
        const lvl = highestNonEmpty();
        if (lvl >= 0 && lvl < cur.level) return `A process arrived in higher-priority queue ${lvl}; ${cur.p.id} (queue ${cur.level}) is preempted.`;
        if (quantumUsed >= quantumFor(cur.level)) {
          return algorithm === 'MLFQ' && cur.level < 2
            ? `${cur.p.id} used its full quantum at Q${cur.level}; it is demoted to Q${cur.level + 1}.`
            : `${cur.p.id} used its full quantum (${quantumFor(cur.level)}); it goes to the tail of its queue.`;
        }
        return null;
      }
      default:
        return null;
    }
  };

  const metricsNow = () => ({ completed: completedCount, contextSwitches });

  rec.push({ time: 0, state: snapshot(), decision: 'Start', explanation: `Simulation starts. ${procs.length} processes will arrive over time. Algorithm: ${algorithmName(algorithm)}.`, line: 1, vars: { clock: 0 } });

  let guard = 0;
  while (completedCount < live.length) {
    if (++guard > 5000 || t > maxTime) throw new Error('Scheduling simulation did not terminate — aborted.');
    const arrived = admit();
    const notes: string[] = [];
    if (arrived.length) notes.push(`Arrived at t=${t}: ${arrived.join(', ')} → ready queue.`);

    // Preemption check
    if (running) {
      const reason = preemptReason(running);
      if (reason) {
        const pre = running;
        if (algorithm === 'MLFQ' && quantumUsed >= quantumFor(pre.level) && pre.level < 2) pre.level += 1;
        queues[pre.level].push(pre);
        notes.push(reason);
        running = null;
        quantumUsed = 0;
      }
    }

    let dispatchedReason = '';
    if (!running) {
      const pick = select();
      if (!pick) {
        // CPU idle
        const last = segments[segments.length - 1];
        if (last && last.pid === 'IDLE' && last.end === t) last.end = t + 1;
        else segments.push({ pid: 'IDLE', start: t, end: t + 1, reason: 'No process is in the ready queue, so the CPU is idle.' });
        rec.push({ time: t, state: snapshot(), decision: 'CPU idle', explanation: [...notes, 'The ready queue is empty — the CPU idles until the next arrival.'].join(' '), active: ['cpu'], line: 2, vars: { clock: t, running: 'idle' }, metrics: metricsNow() });
        t += 1;
        continue;
      }
      const [chosen, reason] = pick;
      removeFromQueues(chosen);
      // Context switch overhead
      if (lastRun && lastRun !== chosen) {
        contextSwitches += 1;
        if (opts.contextSwitch > 0) {
          const csStart = t;
          for (let k = 0; k < opts.contextSwitch; k++) {
            rec.push({ time: t, state: { ...snapshot(true), running: null }, decision: `Context switch → ${chosen.p.id}`, explanation: `Dispatcher saves the state of ${lastRun.p.id} into its PCB and loads ${chosen.p.id}'s context (overhead ${opts.contextSwitch} unit${opts.contextSwitch > 1 ? 's' : ''}).`, active: ['cpu', 'dispatcher'], line: 4, vars: { clock: t, switching_to: chosen.p.id }, metrics: metricsNow() });
            t += 1;
            const a2 = admit();
            if (a2.length) notes.push(`Arrived during context switch: ${a2.join(', ')}.`);
          }
          segments.push({ pid: 'CS', start: csStart, end: t, reason: `Context switch from ${lastRun.p.id} to ${chosen.p.id}.` });
        }
      }
      running = chosen;
      quantumUsed = 0;
      if (chosen.firstStart < 0) chosen.firstStart = t;
      dispatchedReason = reason;
      segments.push({ pid: chosen.p.id, start: t, end: t, reason, queueLevel: levels > 1 ? chosen.level : undefined });
      notes.push(reason);
    }

    // Execute one unit
    const cur: Live = running!;
    const seg = segments[segments.length - 1];
    seg.end = t + 1;
    cur.remaining -= 1;
    quantumUsed += 1;
    lastRun = cur;
    const finished = cur.remaining === 0;
    t += 1;
    if (finished) {
      cur.completion = t;
      completedCount += 1;
      completedOrder.push(cur.p.id);
      running = null;
      quantumUsed = 0;
      notes.push(`${cur.p.id} finished its burst and terminates at t=${t}.`);
    }
    rec.push({
      time: t - 1,
      state: { ...snapshot(), time: t - 1, running: cur.p.id, remaining: { ...snapshot().remaining } },
      decision: dispatchedReason ? `Dispatch ${cur.p.id}` : finished ? `${cur.p.id} completes` : `Run ${cur.p.id}`,
      explanation: notes.length ? notes.join(' ') : `${cur.p.id} continues executing (remaining ${cur.remaining}).`,
      active: ['cpu', cur.p.id],
      line: finished ? 6 : dispatchedReason ? 3 : 5,
      vars: { clock: t - 1, running: cur.p.id, remaining: cur.remaining, quantum_used: finished ? 0 : quantumUsed },
      metrics: metricsNow(),
    });
  }

  const results: ProcResult[] = live.map((l) => {
    const turnaround = l.completion - l.p.arrival;
    return { ...l.p, completion: l.completion, turnaround, waiting: turnaround - l.p.burst, response: l.firstStart - l.p.arrival, firstStart: l.firstStart };
  });
  const firstArrival = Math.min(...procs.map((p) => p.arrival));
  const makespan = Math.max(...results.map((r) => r.completion));
  const busyTime = sum(procs.map((p) => p.burst));
  const span = makespan - firstArrival;
  const metrics: SchedMetrics = {
    avgWaiting: avg(results.map((r) => r.waiting)),
    avgTurnaround: avg(results.map((r) => r.turnaround)),
    avgResponse: avg(results.map((r) => r.response)),
    cpuUtilization: span > 0 ? busyTime / span : 1,
    throughput: span > 0 ? procs.length / span : 0,
    contextSwitches,
    makespan,
    busyTime,
    span,
    firstArrival,
  };
  const finalState = snapshot();
  rec.push({ time: t, state: finalState, decision: 'All processes completed', explanation: `All ${procs.length} processes finished at t=${makespan}. Average waiting time ${fmt(metrics.avgWaiting)}, average turnaround ${fmt(metrics.avgTurnaround)}.`, line: 7, vars: { clock: t }, metrics: { completed: completedCount, contextSwitches, avgWaiting: metrics.avgWaiting, avgTurnaround: metrics.avgTurnaround } });

  return { algorithm, segments: segments.filter((s) => s.end > s.start), results, metrics, trace: rec.done() };
}

/** Runs every algorithm on the same data set. */
export function compareAll(procs: Proc[], opts: SchedOptions, algorithms: SchedulingAlgorithm[] = ALGORITHMS.map((a) => a.id)): SchedResult[] {
  return algorithms.map((a) => runScheduler(a, procs, opts));
}

/** Generates deterministic conclusions from computed comparison results. */
export function conclusions(results: SchedResult[]): string[] {
  if (!results.length) return [];
  const out: string[] = [];
  const best = (key: keyof SchedMetrics, dir: 1 | -1) => {
    const sorted = [...results].sort((a, b) => dir * ((a.metrics[key] as number) - (b.metrics[key] as number)));
    const v = sorted[0].metrics[key] as number;
    return { names: sorted.filter((r) => Math.abs((r.metrics[key] as number) - v) < 1e-9).map((r) => algorithmName(r.algorithm)), v };
  };
  const wt = best('avgWaiting', 1);
  out.push(`Lowest average waiting time: ${wt.names.join(', ')} (${fmt(wt.v)} units).`);
  const tat = best('avgTurnaround', 1);
  out.push(`Lowest average turnaround time: ${tat.names.join(', ')} (${fmt(tat.v)} units).`);
  const rt = best('avgResponse', 1);
  out.push(`Best average response time: ${rt.names.join(', ')} (${fmt(rt.v)} units) — important for interactive systems.`);
  const worst = [...results].sort((a, b) => b.metrics.avgWaiting - a.metrics.avgWaiting)[0];
  out.push(`Highest average waiting time: ${algorithmName(worst.algorithm)} (${fmt(worst.metrics.avgWaiting)} units).`);
  const cs = best('contextSwitches', -1);
  out.push(`Most context switches: ${cs.names.join(', ')} (${cs.v}). Every switch costs overhead in a real system.`);
  const sjf = results.find((r) => r.algorithm === 'SJF');
  const srtf = results.find((r) => r.algorithm === 'SRTF');
  if (sjf && srtf && srtf.metrics.avgWaiting <= sjf.metrics.avgWaiting) out.push('SRTF achieved an average waiting time no worse than SJF, as theory predicts: preemption lets short jobs that arrive later run immediately.');
  const fcfs = results.find((r) => r.algorithm === 'FCFS');
  if (fcfs && sjf && fcfs.metrics.avgWaiting > sjf.metrics.avgWaiting) out.push('FCFS waited longer than SJF on this data, a sign of the convoy effect: short jobs got stuck behind longer ones.');
  return out;
}

/** Seeded random process generator. */
export function randomProcesses(rng: () => number, count = 5): Proc[] {
  const n = Math.max(1, Math.min(LIMITS.maxProcesses, count));
  return Array.from({ length: n }, (_, i) => ({
    id: `P${i + 1}`,
    arrival: i === 0 ? 0 : Math.floor(rng() * 10),
    burst: 1 + Math.floor(rng() * 9),
    priority: 1 + Math.floor(rng() * 5),
    queue: Math.floor(rng() * 3),
  }));
}

export const SAMPLE_PROCESSES: Proc[] = [
  { id: 'P1', arrival: 0, burst: 5, priority: 3, queue: 1 },
  { id: 'P2', arrival: 1, burst: 3, priority: 1, queue: 0 },
  { id: 'P3', arrival: 2, burst: 8, priority: 4, queue: 2 },
  { id: 'P4', arrival: 3, burst: 6, priority: 2, queue: 1 },
  { id: 'P5', arrival: 4, burst: 2, priority: 5, queue: 0 },
];

export const SCHEDULER_PSEUDOCODE = [
  'clock ← 0; ready ← empty queue',
  'while some process is unfinished:',
  '    admit processes with arrival ≤ clock into ready',
  '    if running should be preempted: put it back in ready',
  '    if CPU free: pick next from ready (algorithm rule)',
  '        if picked ≠ last process: perform context switch',
  '    execute running process for 1 time unit; clock ← clock + 1',
  '    if remaining = 0: record completion time',
  'compute TAT = CT − AT, WT = TAT − BT, RT = start − AT',
];

/** Maps trace "line" values to pseudocode line numbers (1-based). */
export const SCHED_LINE_MAP: Record<number, number> = { 1: 1, 2: 5, 3: 5, 4: 6, 5: 7, 6: 8, 7: 9 };
