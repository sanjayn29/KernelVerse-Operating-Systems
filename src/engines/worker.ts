/// <reference lib="webworker" />
import { ALGORITHMS, randomProcesses, runScheduler, type SchedulingAlgorithm } from './scheduling';
import { createRng } from '@/utils/random';

export interface StressRequest { type: 'sched-stress'; seed: number; workloads: number; processes: number; quantum: number; contextSwitch: number }
export interface StressRow { algorithm: SchedulingAlgorithm; avgWaiting: number; avgTurnaround: number; avgResponse: number; contextSwitches: number; wins: number }
export interface StressResponse { type: 'sched-stress'; rows: StressRow[]; workloads: number; ms: number }

/** Runs every scheduling algorithm on many seeded random workloads and averages the metrics. */
export function stress(req: StressRequest): StressResponse {
  const t0 = performance.now();
  const rng = createRng(req.seed);
  const acc = new Map<SchedulingAlgorithm, StressRow>(ALGORITHMS.map((a) => [a.id, { algorithm: a.id, avgWaiting: 0, avgTurnaround: 0, avgResponse: 0, contextSwitches: 0, wins: 0 }]));
  for (let w = 0; w < req.workloads; w++) {
    const procs = randomProcesses(rng, req.processes);
    const res = ALGORITHMS.map((a) => runScheduler(a.id, procs, { quantum: req.quantum, contextSwitch: req.contextSwitch }));
    const best = Math.min(...res.map((r) => r.metrics.avgWaiting));
    for (const r of res) {
      const row = acc.get(r.algorithm)!;
      row.avgWaiting += r.metrics.avgWaiting / req.workloads;
      row.avgTurnaround += r.metrics.avgTurnaround / req.workloads;
      row.avgResponse += r.metrics.avgResponse / req.workloads;
      row.contextSwitches += r.metrics.contextSwitches / req.workloads;
      if (Math.abs(r.metrics.avgWaiting - best) < 1e-9) row.wins += 1;
    }
  }
  return { type: 'sched-stress', rows: [...acc.values()], workloads: req.workloads, ms: performance.now() - t0 };
}

if (typeof self !== 'undefined' && typeof (self as unknown as { importScripts?: unknown }).importScripts === 'function') {
  self.onmessage = (e: MessageEvent<StressRequest>) => {
    if (e.data.type === 'sched-stress') (self as unknown as Worker).postMessage(stress(e.data));
  };
}
