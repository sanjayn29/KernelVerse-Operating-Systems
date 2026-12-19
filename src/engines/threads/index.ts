import { TraceRecorder, type Trace } from '@/types/trace';

export interface ThreadSpec {
  id: string;
  work: number;
}

export interface CoreSlot {
  core: number;
  thread: string | null;
}

export interface MulticoreState {
  time: number;
  cores: (string | null)[];
  remaining: Record<string, number>;
  done: string[];
}

export interface MulticoreResult {
  timeline: (string | null)[][]; // timeline[core][t]
  makespan: number;
  sequentialTime: number;
  speedup: number;
  efficiency: number;
  trace: Trace<MulticoreState>;
}

/**
 * Simulates T threads on C cores with a simple time-sliced scheduler (quantum 1, round-robin
 * rotation). With C = 1 the threads run concurrently (interleaved); with C > 1 they run in parallel.
 */
export function simulateMulticore(threads: ThreadSpec[], cores: number): MulticoreResult {
  if (cores < 1 || cores > 16) throw new Error('Core count must be between 1 and 16.');
  if (!threads.length) throw new Error('Add at least one thread.');
  for (const th of threads) if (!Number.isInteger(th.work) || th.work < 1 || th.work > 40) throw new Error(`${th.id}: work must be 1–40 units.`);
  const remaining: Record<string, number> = Object.fromEntries(threads.map((t) => [t.id, t.work]));
  const queue = threads.map((t) => t.id);
  const timeline: (string | null)[][] = Array.from({ length: cores }, () => []);
  const rec = new TraceRecorder<MulticoreState>();
  const done: string[] = [];
  let t = 0;
  while (queue.length) {
    if (t > 2000) throw new Error('Simulation aborted.');
    const running = queue.splice(0, Math.min(cores, queue.length));
    const cs: (string | null)[] = Array.from({ length: cores }, (_, i) => running[i] ?? null);
    cs.forEach((th, i) => timeline[i].push(th));
    for (const th of running) remaining[th] -= 1;
    const finished = running.filter((th) => remaining[th] === 0);
    done.push(...finished);
    queue.push(...running.filter((th) => remaining[th] > 0));
    rec.push({ time: t, state: { time: t, cores: cs, remaining: { ...remaining }, done: [...done] }, decision: `t=${t}: ${running.join(', ')} running`, explanation: cores === 1 ? `Only one core: ${running[0]} gets this time slice. The other threads wait — they make progress concurrently (interleaved), not simultaneously.` : `${running.length} of ${cores} cores busy: ${running.join(', ')} execute truly in parallel.${finished.length ? ` ${finished.join(', ')} finished.` : ''}`, active: running });
    t += 1;
  }
  const sequentialTime = threads.reduce((a, b) => a + b.work, 0);
  const speedup = sequentialTime / t;
  return { timeline, makespan: t, sequentialTime, speedup, efficiency: speedup / cores, trace: rec.done() };
}

/** Amdahl's law: speedup = 1 / (s + (1 - s) / n). */
export function amdahl(serialFraction: number, cores: number): number {
  if (serialFraction < 0 || serialFraction > 1) throw new Error('Serial fraction must be between 0 and 1.');
  if (cores < 1) throw new Error('Core count must be at least 1.');
  return 1 / (serialFraction + (1 - serialFraction) / cores);
}

export type ThreadModel = 'many-to-one' | 'one-to-one' | 'many-to-many';

export interface ModelOutcome {
  model: ThreadModel;
  kernelThreads: number;
  mapping: number[]; // user thread i -> kernel thread index
  blockedUserThreads: number[];
  canRunInParallel: number;
  explanation: string;
}

/** Analyses what happens when one user thread makes a blocking system call under each model. */
export function analyzeThreadModel(model: ThreadModel, userThreads: number, kernelThreadsMtoM: number, blockingThread: number | null, cores: number): ModelOutcome {
  const k = model === 'many-to-one' ? 1 : model === 'one-to-one' ? userThreads : Math.max(1, Math.min(kernelThreadsMtoM, userThreads));
  const mapping = Array.from({ length: userThreads }, (_, i) => (model === 'many-to-one' ? 0 : model === 'one-to-one' ? i : i % k));
  let blocked: number[] = [];
  let explanation = '';
  if (blockingThread !== null) {
    if (model === 'many-to-one') {
      blocked = mapping.map((_, i) => i);
      explanation = `User thread ${blockingThread + 1} made a blocking system call. All user threads share ONE kernel thread, so the kernel blocks it and every user thread stops.`;
    } else if (model === 'one-to-one') {
      blocked = [blockingThread];
      explanation = `Only the kernel thread of user thread ${blockingThread + 1} blocks. The kernel can schedule the other ${userThreads - 1} threads.`;
    } else {
      blocked = [blockingThread];
      explanation = `The kernel thread serving user thread ${blockingThread + 1} blocks; the thread library re-maps the other user threads onto the remaining ${k - 1} kernel thread(s).`;
    }
  } else {
    explanation = model === 'many-to-one' ? 'Thread management happens in user space — fast, but only one thread can be in the kernel at a time.' : model === 'one-to-one' ? 'Every user thread has its own kernel thread (e.g. Linux, Windows). Maximum concurrency; creating a thread costs a kernel object.' : 'M user threads are multiplexed onto N kernel threads — flexible, but more complex to implement.';
  }
  const activeKernel = new Set(mapping.filter((_, i) => !blocked.includes(i))).size;
  const canRunInParallel = model === 'many-to-one' ? (blocked.length ? 0 : 1) : Math.min(cores, activeKernel);
  return { model, kernelThreads: k, mapping, blockedUserThreads: blocked, canRunInParallel, explanation };
}
