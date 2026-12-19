import type { ModuleId } from '../modules';
import type { Question } from '../types';
import { fundamentalsQ, processesQ, schedulingQ, threadsQ } from './bank1';
import { deadlocksQ, memoryQ, synchronizationQ } from './bank2';
import { diskQ, fileSystemsQ, ioQ, securityQ, virtualizationQ, virtualMemoryQ } from './bank3';
import { runScheduler, type Proc } from '@/engines/scheduling';
import { runReplacement } from '@/engines/paging';
import { runDisk } from '@/engines/disk';
import { bankerSafety } from '@/engines/deadlock';
import { createRng, randInt } from '@/utils/random';
import { round } from '@/utils/format';

export const QUESTIONS: Question[] = [
  ...fundamentalsQ, ...processesQ, ...schedulingQ, ...threadsQ, ...synchronizationQ, ...deadlocksQ, ...memoryQ,
  ...virtualMemoryQ, ...fileSystemsQ, ...diskQ, ...ioQ, ...securityQ, ...virtualizationQ,
];

export const questionsFor = (m: ModuleId): Question[] => QUESTIONS.filter((q) => q.module === m);

/**
 * Interactive simulation challenges: numerical problems whose answers are computed
 * by the real simulation engines from seeded random inputs.
 */
export function generateChallenges(seed: number, count = 5): Question[] {
  const rng = createRng(seed);
  const out: Question[] = [];
  const makers: (() => Question)[] = [
    () => {
      const n = randInt(rng, 3, 4);
      const procs: Proc[] = Array.from({ length: n }, (_, i) => ({ id: `P${i + 1}`, arrival: i === 0 ? 0 : randInt(rng, 0, 6), burst: randInt(rng, 1, 8), priority: 1, queue: 0 }));
      const algo = (['FCFS', 'SJF', 'SRTF'] as const)[randInt(rng, 0, 2)];
      const r = runScheduler(algo, procs, { quantum: 2, contextSwitch: 0 });
      return { id: `gen-sched-${seed}-${out.length}`, module: 'scheduling', type: 'numeric', difficulty: 'intermediate', generated: true, prompt: `${algo}: ${procs.map((p) => `${p.id}(AT ${p.arrival}, BT ${p.burst})`).join(', ')}. What is the average waiting time? (2 decimals)`, answer: round(r.metrics.avgWaiting, 2), tolerance: 0.01, explanation: `Simulated Gantt: ${r.segments.map((s) => `${s.pid} ${s.start}–${s.end}`).join(', ')}. Waiting times: ${r.results.map((x) => `${x.id}=${x.waiting}`).join(', ')} → average ${round(r.metrics.avgWaiting, 2)}.` };
    },
    () => {
      const procs: Proc[] = Array.from({ length: 3 }, (_, i) => ({ id: `P${i + 1}`, arrival: 0, burst: randInt(rng, 2, 9), priority: 1, queue: 0 }));
      const q = randInt(rng, 2, 4);
      const r = runScheduler('RR', procs, { quantum: q, contextSwitch: 0 });
      const target = r.results[randInt(rng, 0, 2)];
      return { id: `gen-rr-${seed}-${out.length}`, module: 'scheduling', type: 'numeric', difficulty: 'intermediate', generated: true, prompt: `Round Robin, q = ${q}, all arrive at 0 in order: ${procs.map((p) => `${p.id}(BT ${p.burst})`).join(', ')}. What is the completion time of ${target.id}?`, answer: target.completion, explanation: `Gantt: ${r.segments.map((s) => `${s.pid} ${s.start}–${s.end}`).join(', ')}. ${target.id} completes at ${target.completion}.` };
    },
    () => {
      const refs = Array.from({ length: 10 }, () => randInt(rng, 0, 5));
      const frames = randInt(rng, 3, 4);
      const algo = (['FIFO', 'LRU', 'OPT'] as const)[randInt(rng, 0, 2)];
      const r = runReplacement(algo, refs, frames);
      return { id: `gen-page-${seed}-${out.length}`, module: 'virtual-memory', type: 'numeric', difficulty: 'intermediate', generated: true, prompt: `${algo} with ${frames} frames on reference string ${refs.join(' ')}. How many page faults?`, answer: r.faults, explanation: `Frame contents after each reference: ${r.steps.map((s) => `[${s.frames.map((f) => (f === null ? '-' : f)).join(' ')}]${s.hit ? 'H' : 'F'}`).join(' ')} → ${r.faults} faults.` };
    },
    () => {
      const reqs = Array.from({ length: 6 }, () => randInt(rng, 0, 199));
      const head = randInt(rng, 20, 180);
      const algo = (['SSTF', 'LOOK', 'FCFS'] as const)[randInt(rng, 0, 2)];
      const r = runDisk(algo, { requests: reqs, head, cylinders: 200, direction: 'up' });
      return { id: `gen-disk-${seed}-${out.length}`, module: 'disk', type: 'numeric', difficulty: 'intermediate', generated: true, prompt: `${algo}${algo === 'LOOK' ? ' (moving toward higher cylinders)' : ''}: head at ${head}, requests ${reqs.join(', ')} (cylinders 0–199). Total head movement?`, answer: r.totalMovement, explanation: `Head path: ${r.path.join(' → ')} = ${r.totalMovement} cylinders.` };
    },
    () => {
      const n = 4;
      const m = 3;
      const max = Array.from({ length: n }, () => Array.from({ length: m }, () => randInt(rng, 1, 6)));
      const allocation = max.map((row) => row.map((x) => randInt(rng, 0, x)));
      const available = Array.from({ length: m }, () => randInt(rng, 0, 3));
      const r = bankerSafety({ allocation, max, available });
      return { id: `gen-bank-${seed}-${out.length}`, module: 'deadlocks', type: 'tf', difficulty: 'advanced', generated: true, options: ['Safe', 'Unsafe'], prompt: `Banker's: Available = (${available.join(',')}). Allocation = ${allocation.map((r2, i) => `P${i}(${r2.join(',')})`).join(' ')}; Max = ${max.map((r2, i) => `P${i}(${r2.join(',')})`).join(' ')}. Is the state safe?`, answer: r.safe ? 0 : 1, explanation: r.safe ? `Safe sequence found: ⟨${r.sequence.map((s) => `P${s}`).join(', ')}⟩.` : `No order lets every process finish; after ⟨${r.sequence.map((s) => `P${s}`).join(', ') || 'none'}⟩ no remaining Need fits Work.` };
    },
  ];
  for (let i = 0; i < count; i++) out.push(makers[i % makers.length]());
  return out;
}

export function shuffleQuestions(qs: Question[], seed: number): Question[] {
  const rng = createRng(seed);
  const a = [...qs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function isCorrect(q: Question, response: number | null): boolean {
  if (response === null || Number.isNaN(response)) return false;
  if (q.type === 'numeric') return Math.abs(response - q.answer) <= (q.tolerance ?? 0.001);
  return response === q.answer;
}
