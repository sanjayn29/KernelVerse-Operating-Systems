import { describe, expect, it } from 'vitest';
import { compareAll, conclusions, randomProcesses, runScheduler, validateProcesses, type Proc } from './index';
import { createRng } from '@/utils/random';

const P = (id: string, arrival: number, burst: number, priority = 0, queue = 0): Proc => ({ id, arrival, burst, priority, queue });
const opts = { quantum: 2, contextSwitch: 0 };
const wt = (r: ReturnType<typeof runScheduler>) => Object.fromEntries(r.results.map((x) => [x.id, x.waiting]));

describe('CPU scheduling — textbook examples (Silberschatz)', () => {
  it('FCFS: 24,3,3 at t=0 → avg WT 17', () => {
    const r = runScheduler('FCFS', [P('P1', 0, 24), P('P2', 0, 3), P('P3', 0, 3)], opts);
    expect(wt(r)).toEqual({ P1: 0, P2: 24, P3: 27 });
    expect(r.metrics.avgWaiting).toBe(17);
    expect(r.metrics.avgTurnaround).toBe(27);
  });

  it('SJF non-preemptive: 6,8,7,3 → avg WT 7', () => {
    const r = runScheduler('SJF', [P('P1', 0, 6), P('P2', 0, 8), P('P3', 0, 7), P('P4', 0, 3)], opts);
    expect(wt(r)).toEqual({ P1: 3, P2: 16, P3: 9, P4: 0 });
    expect(r.metrics.avgWaiting).toBe(7);
  });

  it('SRTF: (0,8),(1,4),(2,9),(3,5) → avg WT 6.5', () => {
    const r = runScheduler('SRTF', [P('P1', 0, 8), P('P2', 1, 4), P('P3', 2, 9), P('P4', 3, 5)], opts);
    expect(wt(r)).toEqual({ P1: 9, P2: 0, P3: 15, P4: 2 });
    expect(r.metrics.avgWaiting).toBe(6.5);
    expect(r.segments.filter((s) => s.pid !== 'IDLE' && s.pid !== 'CS').map((s) => s.pid)).toEqual(['P1', 'P2', 'P4', 'P1', 'P3']);
  });

  it('Round Robin q=4: 24,3,3 → avg WT 17/3', () => {
    const r = runScheduler('RR', [P('P1', 0, 24), P('P2', 0, 3), P('P3', 0, 3)], { quantum: 4, contextSwitch: 0 });
    expect(wt(r)).toEqual({ P1: 6, P2: 4, P3: 7 });
    expect(r.metrics.avgWaiting).toBeCloseTo(17 / 3);
    expect(r.metrics.contextSwitches).toBe(3); // P1→P2, P2→P3, P3→P1 (P1 re-dispatching itself is not a switch)
  });

  it('Priority non-preemptive → avg WT 8.2', () => {
    const r = runScheduler('PRIO_NP', [P('P1', 0, 10, 3), P('P2', 0, 1, 1), P('P3', 0, 2, 4), P('P4', 0, 1, 5), P('P5', 0, 5, 2)], opts);
    expect(wt(r)).toEqual({ P1: 6, P2: 0, P3: 16, P4: 18, P5: 1 });
    expect(r.metrics.avgWaiting).toBeCloseTo(8.2);
  });

  it('Priority preemptive: higher-priority arrival preempts', () => {
    const r = runScheduler('PRIO_P', [P('P1', 0, 5, 3), P('P2', 2, 2, 1)], opts);
    expect(r.segments.map((s) => [s.pid, s.start, s.end])).toEqual([['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 7]]);
  });

  it('HRRN (Stallings): A B C E D order', () => {
    const r = runScheduler('HRRN', [P('A', 0, 3), P('B', 2, 6), P('C', 4, 4), P('D', 6, 5), P('E', 8, 2)], opts);
    expect(r.segments.map((s) => [s.pid, s.start, s.end])).toEqual([['A', 0, 3], ['B', 3, 9], ['C', 9, 13], ['E', 13, 15], ['D', 15, 20]]);
  });
});

describe('CPU scheduling — edge cases', () => {
  it('handles CPU idle periods', () => {
    const r = runScheduler('FCFS', [P('P1', 2, 3), P('P2', 10, 1)], opts);
    expect(r.segments.map((s) => s.pid)).toEqual(['IDLE', 'P1', 'IDLE', 'P2']);
    expect(r.results.find((x) => x.id === 'P2')!.completion).toBe(11);
    expect(r.metrics.cpuUtilization).toBeCloseTo(4 / 9);
  });

  it('simultaneous arrivals are served in input order on ties', () => {
    const r = runScheduler('SJF', [P('P1', 0, 2), P('P2', 0, 2), P('P3', 0, 2)], opts);
    expect(r.segments.map((s) => s.pid)).toEqual(['P1', 'P2', 'P3']);
  });

  it('RR: new arrivals enter the queue before the preempted process', () => {
    const r = runScheduler('RR', [P('P1', 0, 4), P('P2', 2, 2)], { quantum: 2, contextSwitch: 0 });
    expect(r.segments.map((s) => s.pid)).toEqual(['P1', 'P2', 'P1']);
  });

  it('context switch overhead inserts CS segments and is excluded from utilisation numerator', () => {
    const r = runScheduler('RR', [P('P1', 0, 3), P('P2', 0, 3)], { quantum: 2, contextSwitch: 1 });
    expect(r.segments.map((s) => s.pid)).toEqual(['P1', 'CS', 'P2', 'CS', 'P1', 'CS', 'P2']);
    expect(r.metrics.contextSwitches).toBe(3);
    expect(r.metrics.makespan).toBe(9);
    expect(r.metrics.cpuUtilization).toBeCloseTo(6 / 9);
  });

  it('rejects invalid time quantum and empty queues', () => {
    expect(validateProcesses([], opts).ok).toBe(false);
    expect(validateProcesses([P('P1', 0, 1)], { quantum: 0, contextSwitch: 0 }, 'RR').ok).toBe(false);
    expect(() => runScheduler('RR', [P('P1', 0, 1)], { quantum: 0, contextSwitch: 0 })).toThrow(/quantum/i);
    expect(() => runScheduler('FCFS', [P('P1', 0, 0)], opts)).toThrow(/burst/i);
    expect(validateProcesses([P('P1', 0, 1), P('P1', 1, 1)], opts).ok).toBe(false);
  });

  it('FCFS does not need a valid quantum', () => {
    expect(() => runScheduler('FCFS', [P('P1', 0, 1)], { quantum: 0, contextSwitch: 0 })).not.toThrow();
  });

  it('MLQ: system queue preempts batch queue', () => {
    const r = runScheduler('MLQ', [P('B', 0, 4, 0, 2), P('S', 1, 2, 0, 0)], opts);
    expect(r.segments.map((s) => [s.pid, s.start, s.end])).toEqual([['B', 0, 1], ['S', 1, 3], ['B', 3, 6]]);
  });

  it('MLFQ: long job is demoted through the queues', () => {
    const r = runScheduler('MLFQ', [P('L', 0, 10), P('S', 0, 1)], { quantum: 2, contextSwitch: 0 });
    const L = r.segments.filter((s) => s.pid === 'L');
    expect(L.map((s) => s.queueLevel)).toEqual([0, 1, 2]);
    expect(L.map((s) => s.end - s.start)).toEqual([2, 4, 4]);
  });

  it('every algorithm conserves work and produces consistent metrics on random data', () => {
    const rng = createRng(42);
    for (let k = 0; k < 20; k++) {
      const procs = randomProcesses(rng, 6);
      for (const res of compareAll(procs, { quantum: 3, contextSwitch: k % 2 })) {
        for (const p of res.results) {
          const executed = res.segments.filter((s) => s.pid === p.id).reduce((a, s) => a + s.end - s.start, 0);
          expect(executed).toBe(p.burst);
          expect(p.turnaround).toBe(p.completion - p.arrival);
          expect(p.waiting).toBe(p.turnaround - p.burst);
          expect(p.response).toBeGreaterThanOrEqual(0);
          expect(p.waiting).toBeGreaterThanOrEqual(p.response);
        }
        // segments never overlap
        const segs = [...res.segments].sort((a, b) => a.start - b.start);
        for (let i = 1; i < segs.length; i++) expect(segs[i].start).toBeGreaterThanOrEqual(segs[i - 1].end);
        expect(res.trace.length).toBeGreaterThan(1);
      }
    }
  });

  it('SRTF average waiting is never worse than SJF (with zero overhead)', () => {
    const rng = createRng(7);
    for (let k = 0; k < 30; k++) {
      const procs = randomProcesses(rng, 5);
      const [sjf, srtf] = compareAll(procs, { quantum: 2, contextSwitch: 0 }, ['SJF', 'SRTF']);
      expect(srtf.metrics.avgWaiting).toBeLessThanOrEqual(sjf.metrics.avgWaiting + 1e-9);
    }
  });

  it('generates conclusions from computed results', () => {
    const res = compareAll([P('P1', 0, 8), P('P2', 1, 4), P('P3', 2, 9), P('P4', 3, 5)], opts);
    const c = conclusions(res);
    expect(c[0]).toMatch(/Lowest average waiting time: Shortest Remaining Time First/);
  });
});
