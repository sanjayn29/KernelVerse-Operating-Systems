import { describe, expect, it } from 'vitest';
import { BELADY_STRING, beladyCheck, compareReplacement, effectiveAccessTime, eatWithFaults, findAnomalies, runReplacement, simulateTlb, TEXTBOOK_STRING, validateReferenceString, workingSets } from './index';

describe('page replacement — textbook reference string', () => {
  it('FIFO 3 frames → 15 faults', () => expect(runReplacement('FIFO', TEXTBOOK_STRING, 3).faults).toBe(15));
  it('OPT 3 frames → 9 faults', () => expect(runReplacement('OPT', TEXTBOOK_STRING, 3).faults).toBe(9));
  it('LRU 3 frames → 12 faults', () => expect(runReplacement('LRU', TEXTBOOK_STRING, 3).faults).toBe(12));
  it('Second Chance and Clock give the same faults', () => {
    for (const f of [2, 3, 4, 5]) expect(runReplacement('SECOND_CHANCE', TEXTBOOK_STRING, f).faults).toBe(runReplacement('CLOCK', TEXTBOOK_STRING, f).faults);
  });
  it('OPT is a lower bound for every algorithm', () => {
    for (const f of [1, 2, 3, 4, 5, 6]) {
      const all = compareReplacement(TEXTBOOK_STRING, f);
      const opt = all.find((r) => r.algorithm === 'OPT')!.faults;
      for (const r of all) expect(r.faults).toBeGreaterThanOrEqual(opt);
    }
  });
  it('hits + faults = references and frames never hold duplicates', () => {
    for (const r of compareReplacement(TEXTBOOK_STRING, 4)) {
      expect(r.hits + r.faults).toBe(TEXTBOOK_STRING.length);
      for (const s of r.steps) {
        const pages = s.frames.filter((x) => x !== null);
        expect(new Set(pages).size).toBe(pages.length);
        expect(s.frames).toContain(s.ref);
      }
    }
  });
  it('LRU victim is the least recently used page', () => {
    const r = runReplacement('LRU', [1, 2, 3, 1, 4], 3);
    expect(r.steps[4].victim).toBe(2);
  });
  it('LFU evicts the least used page (ties → FIFO)', () => {
    const r = runReplacement('LFU', [1, 1, 2, 3, 4], 3);
    expect(r.steps[4].victim).toBe(2);
  });
});

describe("Belady's anomaly", () => {
  it('FIFO: 3 frames → 9 faults, 4 frames → 10 faults', () => {
    expect(runReplacement('FIFO', BELADY_STRING, 3).faults).toBe(9);
    expect(runReplacement('FIFO', BELADY_STRING, 4).faults).toBe(10);
    expect(findAnomalies(beladyCheck(BELADY_STRING, 5))).toContain(4);
  });
  it('LRU (a stack algorithm) never shows the anomaly', () => {
    expect(findAnomalies(beladyCheck(BELADY_STRING, 7, 'LRU'))).toEqual([]);
    expect(findAnomalies(beladyCheck(TEXTBOOK_STRING, 7, 'OPT'))).toEqual([]);
  });
});

describe('validation', () => {
  it('rejects invalid references and frame counts', () => {
    expect(validateReferenceString([], 3)).not.toHaveLength(0);
    expect(validateReferenceString([1, -2], 3)).not.toHaveLength(0);
    expect(validateReferenceString([1, 2], 0)).not.toHaveLength(0);
    expect(() => runReplacement('FIFO', [1, 2.5], 3)).toThrow();
  });
});

describe('TLB and effective access time', () => {
  it('EAT formula (h=0.8, t=20, m=100) = 140 ns', () => expect(effectiveAccessTime(0.8, 20, 100)).toBeCloseTo(140));
  it('EAT with faults', () => expect(eatWithFaults(0.001, 200, 8_000_000)).toBeCloseTo(8199.8));
  it('classifies TLB hits, misses and page faults', () => {
    const r = simulateTlb([1, 2, 1, 3, 1, 4, 2], { tlbSize: 2, frames: 3, tlbTime: 10, memTime: 100, faultTime: 1000 });
    const outs = r.trace.map((s) => s.state.outcome);
    expect(outs).toEqual(['page-fault', 'page-fault', 'tlb-hit', 'page-fault', 'tlb-hit', 'page-fault', 'tlb-miss']); // FIFO evicted page 1, so page 2 is still resident
    expect(r.counts.tlbHit).toBe(2);
    expect(r.counts.fault).toBe(4);
  });
  it('a TLB miss with a resident page costs t + 2m', () => {
    const r = simulateTlb([1, 2, 3, 1], { tlbSize: 2, frames: 4, tlbTime: 10, memTime: 100, faultTime: 1000 });
    expect(r.trace[3].state.outcome).toBe('tlb-miss');
    expect(r.trace[3].state.time).toBe(210);
  });
});

describe('working set', () => {
  it('computes W(t, Δ)', () => {
    const ws = workingSets([1, 2, 1, 3, 4, 4], 3);
    expect(ws[2]).toEqual([1, 2]);
    expect(ws[5]).toEqual([3, 4]);
  });
});
