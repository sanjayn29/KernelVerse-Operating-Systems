import { describe, expect, it } from 'vitest';
import { compareIoMethods, simulateSpooler } from './index';
import { checkAccess, matrixCheck, parseMode, aclFor } from '../security';
import { amdahl, analyzeThreadModel, simulateMulticore } from '../threads';

describe('spooler', () => {
  it('prints jobs FIFO and finishes all', () => {
    const t = simulateSpooler([{ id: 'J1', owner: 'a', pages: 3, submitted: 0 }, { id: 'J2', owner: 'b', pages: 2, submitted: 0 }], 1);
    const done = t[t.length - 1].state.done;
    expect(done.map((d) => [d.job.id, d.finished])).toEqual([['J1', 3], ['J2', 5]]);
  });
  it('priority policy reorders queued jobs', () => {
    const t = simulateSpooler([{ id: 'J1', owner: 'a', pages: 2, submitted: 0, priority: 5 }, { id: 'J2', owner: 'b', pages: 2, submitted: 0, priority: 5 }, { id: 'J3', owner: 'c', pages: 1, submitted: 1, priority: 1 }], 1, 'priority');
    expect(t[t.length - 1].state.done.map((d) => d.job.id)).toEqual(['J1', 'J3', 'J2']);
  });
});

describe('I/O method comparison', () => {
  it('DMA uses the least CPU time; PIO keeps the CPU fully busy', () => {
    const [pio, intr, dma] = compareIoMethods({ bytes: 4096, deviceTimePerByte: 2, cpuTimePerByte: 0.1, interruptOverhead: 1, dmaSetup: 5, dmaBlockSize: 512 });
    expect(pio.cpuFree).toBe(0);
    expect(dma.cpuBusy).toBeLessThan(intr.cpuBusy);
    expect(intr.cpuBusy).toBeLessThan(pio.cpuBusy);
    expect(dma.interrupts).toBe(8);
  });
});

describe('protection', () => {
  const file = { name: 'report.txt', owner: 'alice', group: 'staff', mode: 0o640 };
  it('applies exactly one permission class', () => {
    expect(checkAccess({ name: 'alice', groups: ['staff'] }, file, 'w').granted).toBe(true);
    expect(checkAccess({ name: 'bob', groups: ['staff'] }, file, 'r').granted).toBe(true);
    expect(checkAccess({ name: 'bob', groups: ['staff'] }, file, 'w').granted).toBe(false);
    expect(checkAccess({ name: 'eve', groups: [] }, file, 'r').granted).toBe(false);
    // owner with fewer rights than group is still denied (only owner bits apply)
    expect(checkAccess({ name: 'alice', groups: ['staff'] }, { ...file, mode: 0o070 }, 'r').granted).toBe(false);
  });
  it('root bypasses r/w but needs an x bit to execute', () => {
    expect(checkAccess({ name: 'root', groups: [], isRoot: true }, { ...file, mode: 0o000 }, 'w').granted).toBe(true);
    expect(checkAccess({ name: 'root', groups: [], isRoot: true }, { ...file, mode: 0o644 }, 'x').granted).toBe(false);
  });
  it('parses modes', () => {
    expect(parseMode('755')).toBe(0o755);
    expect(parseMode('rw-r-----')).toBe(0o640);
    expect(parseMode('999')).toBeNull();
  });
  it('access matrix and ACL derivation', () => {
    const m = { domains: ['D1', 'D2'], objects: ['F1'], cells: { 'D1|F1': ['read' as const, 'write' as const] } };
    expect(matrixCheck(m, 'D1', 'F1', 'write').granted).toBe(true);
    expect(matrixCheck(m, 'D2', 'F1', 'read').granted).toBe(false);
    expect(aclFor(m, 'F1')).toEqual([{ domain: 'D1', rights: ['read', 'write'] }]);
  });
});

describe('threads', () => {
  it('parallel execution reduces makespan', () => {
    const th = [{ id: 'T1', work: 4 }, { id: 'T2', work: 4 }, { id: 'T3', work: 4 }, { id: 'T4', work: 4 }];
    expect(simulateMulticore(th, 1).makespan).toBe(16);
    const p = simulateMulticore(th, 4);
    expect(p.makespan).toBe(4);
    expect(p.speedup).toBe(4);
    expect(simulateMulticore(th, 3).makespan).toBe(6);
  });
  it("Amdahl's law", () => {
    expect(amdahl(0.25, 2)).toBeCloseTo(1.6);
    expect(amdahl(0, 8)).toBe(8);
    expect(() => amdahl(2, 2)).toThrow();
  });
  it('many-to-one blocks every thread on a blocking call', () => {
    expect(analyzeThreadModel('many-to-one', 4, 2, 1, 4).blockedUserThreads).toEqual([0, 1, 2, 3]);
    expect(analyzeThreadModel('one-to-one', 4, 2, 1, 4).blockedUserThreads).toEqual([1]);
    expect(analyzeThreadModel('one-to-one', 4, 2, null, 2).canRunInParallel).toBe(2);
  });
});

import { ioTransferTrace } from './index';

describe('I/O transfer traces', () => {
  const last = (m: 'pio' | 'interrupt' | 'dma', bytes = 8, dev = 2, block = 4) => { const t = ioTransferTrace(m, bytes, dev, block); return t[t.length - 1].state; };
  it('PIO keeps the CPU busy for the entire transfer', () => {
    const s = last('pio');
    expect(s.transferred).toBe(8);
    expect(s.userUnits).toBe(0);
    expect(s.cpuIoUnits).toBe(8 * 3); // 2 polls + 1 copy per byte
    expect(s.interrupts).toBe(0);
  });
  it('interrupt-driven I/O raises one interrupt per byte', () => {
    const s = last('interrupt');
    expect(s.interrupts).toBe(8);
    expect(s.cpuIoUnits).toBe(8);
    expect(s.userUnits).toBe(16);
  });
  it('DMA raises one interrupt per block and frees the CPU', () => {
    const s = last('dma');
    expect(s.interrupts).toBe(2);
    expect(s.cpuIoUnits).toBe(1);
    expect(s.userUnits).toBe(24);
    expect(last('dma', 10, 1, 4).interrupts).toBe(3); // 4 + 4 + 2
  });
  it('validates input', () => {
    expect(() => ioTransferTrace('pio', 0, 1)).toThrow();
    expect(() => ioTransferTrace('dma', 4, 9)).toThrow();
  });
});
