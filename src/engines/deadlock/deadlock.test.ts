import { describe, expect, it } from 'vitest';
import { analyzeRag, bankerRequest, bankerSafety, computeNeed, detectDeadlock, TEXTBOOK_BANKER, validateBanker } from './index';

describe("Banker's algorithm", () => {
  it('computes Need = Max − Allocation', () => {
    expect(computeNeed(TEXTBOOK_BANKER.allocation, TEXTBOOK_BANKER.max)).toEqual([[7, 4, 3], [1, 2, 2], [6, 0, 0], [0, 1, 1], [4, 3, 1]]);
  });

  it('textbook state is safe with sequence P1, P3, P4, P0, P2', () => {
    const r = bankerSafety(TEXTBOOK_BANKER);
    expect(r.safe).toBe(true);
    expect(r.sequence).toEqual([1, 3, 4, 0, 2]);
    expect(r.trace[r.trace.length - 1].decision).toBe('SAFE state');
  });

  it('P1 request (1,0,2) is granted', () => {
    const o = bankerRequest(TEXTBOOK_BANKER, 1, [1, 0, 2]);
    expect(o.granted).toBe(true);
    expect(o.newState!.available).toEqual([2, 3, 0]);
  });

  it('P4 request (3,3,0) must wait (exceeds available)', () => {
    const o = bankerRequest(bankerRequest(TEXTBOOK_BANKER, 1, [1, 0, 2]).newState!, 4, [3, 3, 0]);
    expect(o.granted).toBe(false);
    expect(o.reason).toMatch(/WAIT/);
  });

  it('P0 request (0,2,0) after P1 grant leads to an unsafe state', () => {
    const o = bankerRequest(bankerRequest(TEXTBOOK_BANKER, 1, [1, 0, 2]).newState!, 0, [0, 2, 0]);
    expect(o.granted).toBe(false);
    expect(o.reason).toMatch(/UNSAFE/);
  });

  it('rejects requests exceeding need and invalid matrices', () => {
    expect(bankerRequest(TEXTBOOK_BANKER, 3, [1, 1, 1]).reason).toMatch(/exceeds its remaining Need/);
    expect(validateBanker({ allocation: [[2]], max: [[1]], available: [0] })).not.toHaveLength(0);
    expect(() => bankerSafety({ allocation: [[-1]], max: [[1]], available: [0] })).toThrow();
  });

  it('detects an unsafe state', () => {
    const r = bankerSafety({ allocation: [[1, 0], [0, 1]], max: [[2, 1], [1, 2]], available: [0, 0] });
    expect(r.safe).toBe(false);
  });
});

describe('deadlock detection', () => {
  it('detection algorithm (Silberschatz example): no deadlock, then deadlock after P2 requests one C', () => {
    const alloc = [[0, 1, 0], [2, 0, 0], [3, 0, 3], [2, 1, 1], [0, 0, 2]];
    const req = [[0, 0, 0], [2, 0, 2], [0, 0, 0], [1, 0, 0], [0, 0, 2]];
    expect(detectDeadlock(alloc, req, [0, 0, 0]).deadlocked).toEqual([]);
    const req2 = req.map((r) => [...r]);
    req2[2] = [0, 0, 1];
    expect(detectDeadlock(alloc, req2, [0, 0, 0]).deadlocked).toEqual([1, 2, 3, 4]);
  });

  it('RAG: single-instance cycle is a deadlock', () => {
    const a = analyzeRag({
      processes: ['P1', 'P2'],
      resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }],
      edges: [
        { from: 'R1', to: 'P1', kind: 'assignment' },
        { from: 'P1', to: 'R2', kind: 'request' },
        { from: 'R2', to: 'P2', kind: 'assignment' },
        { from: 'P2', to: 'R1', kind: 'request' },
      ],
    });
    expect(a.verdict).toBe('cycle-deadlock');
    expect(a.deadlocked.sort()).toEqual(['P1', 'P2']);
  });

  it('RAG: multi-instance cycle without deadlock (Silberschatz Fig. 7.3)', () => {
    const a = analyzeRag({
      processes: ['P1', 'P2', 'P3', 'P4'],
      resources: [{ id: 'R1', instances: 2 }, { id: 'R2', instances: 2 }],
      edges: [
        { from: 'P1', to: 'R1', kind: 'request' },
        { from: 'R1', to: 'P2', kind: 'assignment' },
        { from: 'R1', to: 'P3', kind: 'assignment' },
        { from: 'P3', to: 'R2', kind: 'request' },
        { from: 'R2', to: 'P1', kind: 'assignment' },
        { from: 'R2', to: 'P4', kind: 'assignment' },
      ],
    });
    expect(a.cycle).not.toBeNull();
    expect(a.verdict).toBe('cycle-no-deadlock');
    expect(a.deadlocked).toEqual([]);
  });

  it('RAG: no cycle → no deadlock', () => {
    const a = analyzeRag({ processes: ['P1'], resources: [{ id: 'R1', instances: 1 }], edges: [{ from: 'P1', to: 'R1', kind: 'request' }] });
    expect(a.verdict).toBe('no-cycle');
  });
});
