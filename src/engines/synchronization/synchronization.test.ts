import { describe, expect, it } from 'vitest';
import { enumerateInterleavings, semSignal, semWait, simulateDining, simulatePeterson, simulateProducerConsumer, simulateRace, simulateReadersWriters, type Semaphore } from './index';

describe('race condition', () => {
  it('a synchronised counter is always correct', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = simulateRace({ threads: 3, iterations: 4, sync: true, seed });
      expect(r.finalValue).toBe(12);
      // mutual exclusion: lock owner never changes while held
      for (const s of r.trace) {
        const inside = s.state.threads.filter((t) => t.pc > 1 || (t.pc === 1 && s.state.lockOwner === t.id));
        expect(inside.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('some unsynchronised interleaving loses updates', () => {
    const results = new Set<number>();
    for (let seed = 1; seed < 60; seed++) results.add(simulateRace({ threads: 2, iterations: 3, sync: false, seed }).finalValue);
    expect([...results].some((v) => v < 6)).toBe(true);
  });

  it('a fixed schedule reproduces the classic lost update', () => {
    // T1 read, T2 read, T1 add, T1 write, T2 add, T2 write
    const r = simulateRace({ threads: 2, iterations: 1, sync: false, seed: 1, schedule: [0, 1, 0, 0, 1, 1] });
    expect(r.finalValue).toBe(1);
    expect(r.lostUpdates).toBe(1);
  });

  it('enumerates all 20 interleavings with results 1 or 2', () => {
    const all = enumerateInterleavings();
    expect(all).toHaveLength(20);
    expect(new Set(all.map((x) => x.result))).toEqual(new Set([1, 2]));
    expect(all.filter((x) => x.result === 2)).toHaveLength(2); // only fully serial orders are correct
  });
});

describe('semaphores', () => {
  it('wait blocks at zero and signal wakes a waiter', () => {
    const s: Semaphore = { name: 's', value: 1, queue: [] };
    expect(semWait(s, 'A')).toBe(true);
    expect(semWait(s, 'B')).toBe(false);
    expect(s.queue).toEqual(['B']);
    expect(semSignal(s)).toBe('B');
    expect(s.value).toBe(0);
    expect(semSignal(s)).toBeNull();
    expect(s.value).toBe(1);
  });
});

describe('producer–consumer', () => {
  it('never overflows or underflows and conserves items', () => {
    const t = simulateProducerConsumer({ bufferSize: 3, producers: 2, consumers: 1, producerPeriod: 1, consumerPeriod: 3, ticks: 60 });
    for (const s of t) {
      const filled = s.state.buffer.filter((x) => x !== null).length;
      expect(filled).toBe(s.state.produced - s.state.consumed);
      expect(filled).toBeLessThanOrEqual(3);
      expect(s.state.empty.value + s.state.full.value).toBeLessThanOrEqual(3);
      expect(s.state.empty.value).toBeGreaterThanOrEqual(0);
    }
    const last = t[t.length - 1].state;
    expect(last.consumed).toBeGreaterThan(0);
    expect(t.some((s) => s.state.actors.some((a) => a.status === 'waiting-empty'))).toBe(true); // fast producers block
  });

  it('fast consumers block on full', () => {
    const t = simulateProducerConsumer({ bufferSize: 4, producers: 1, consumers: 2, producerPeriod: 4, consumerPeriod: 1, ticks: 30 });
    expect(t.some((s) => s.state.actors.some((a) => a.status === 'waiting-full'))).toBe(true);
  });
});

describe('dining philosophers', () => {
  it('naive strategy deadlocks with a synchronised start', () => {
    const t = simulateDining({ strategy: 'naive', ticks: 50, seed: 3, synchronizedStart: true });
    expect(t[t.length - 1].state.deadlocked).toBe(true);
  });

  it.each(['ordered', 'atomic', 'limit4'] as const)('%s strategy never deadlocks and never shares a fork', (strategy) => {
    for (let seed = 1; seed < 15; seed++) {
      const t = simulateDining({ strategy, ticks: 150, seed, synchronizedStart: seed % 2 === 0 });
      for (const s of t) {
        expect(s.state.deadlocked).toBe(false);
        const eating = s.state.philosophers.filter((p) => p.state === 'eating');
        for (const p of eating) expect(p.holding).toHaveLength(2);
        const held = s.state.philosophers.flatMap((p) => p.holding);
        expect(new Set(held).size).toBe(held.length);
      }
      expect(t[t.length - 1].state.philosophers.every((p) => p.meals > 0)).toBe(true);
    }
  });
});

describe("Peterson's algorithm", () => {
  it('guarantees mutual exclusion under random interleavings', () => {
    for (let seed = 1; seed < 50; seed++) {
      const r = simulatePeterson(200, seed);
      expect(r.violation).toBe(false);
    }
    const r = simulatePeterson(400, 9);
    const last = r.trace[r.trace.length - 1].state;
    expect(last.entries[0] + last.entries[1]).toBeGreaterThan(5);
  });
});

describe('readers–writers', () => {
  const reqs = [
    { id: 'R1', kind: 'R' as const, arrival: 0, duration: 4 },
    { id: 'W1', kind: 'W' as const, arrival: 1, duration: 2 },
    { id: 'R2', kind: 'R' as const, arrival: 2, duration: 2 },
  ];
  it('reader preference lets R2 join R1 before W1', () => {
    const { finish } = simulateReadersWriters(reqs, 'readers');
    expect(finish.R2).toBeLessThan(finish.W1);
  });
  it('writer preference makes R2 wait for W1', () => {
    const { finish, trace } = simulateReadersWriters(reqs, 'writers');
    expect(finish.W1).toBeLessThan(finish.R2);
    for (const s of trace) {
      const w = s.state.active.filter((a) => a.kind === 'W').length;
      expect(w === 0 || s.state.active.length === 1).toBe(true);
    }
  });
});
