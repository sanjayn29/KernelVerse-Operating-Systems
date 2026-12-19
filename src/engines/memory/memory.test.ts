import { describe, expect, it } from 'vitest';
import { allocate, compact, createMemory, deallocate, memoryStats, runAllocationSequence, translatePaging, translateSegment, validateSegments, type MemoryState } from './index';

/** Builds the classic hole layout 100, 500, 200, 300, 600 (separated by 10 KB used blocks). */
function classic(): MemoryState {
  let m = createMemory(1750);
  const sizes = [100, 500, 200, 300, 600];
  let i = 0;
  for (const s of sizes) {
    m = allocate(m, `H${i}`, s, 'first').state;
    m = allocate(m, `U${i}`, 10, 'first').state;
    i++;
  }
  for (let k = 0; k < sizes.length; k++) m = deallocate(m, `H${k}`).state;
  return m;
}

describe('contiguous allocation (Silberschatz exercise: 212, 417, 112, 426)', () => {
  const place = (strategy: 'first' | 'best' | 'worst' | 'next') => {
    let m = classic();
    return [212, 417, 112, 426].map((size, i) => {
      const out = allocate(m, `P${i + 1}`, size, strategy);
      if (out.ok) m = out.state;
      return out.ok ? out.chosen!.size : null;
    });
  };
  it('first fit', () => expect(place('first')).toEqual([500, 600, 288, null]));
  it('best fit', () => expect(place('best')).toEqual([300, 500, 200, 600]));
  it('worst fit', () => expect(place('worst')).toEqual([600, 500, 388, null]));
  it("next fit resumes after the last placement", () => expect(place("next")).toEqual([500, 600, 183, null]));
});

describe('memory operations', () => {
  it('reports external fragmentation vs insufficient memory', () => {
    let m = createMemory(100);
    m = allocate(m, 'A', 30, 'first').state;
    m = allocate(m, 'B', 30, 'first').state;
    m = allocate(m, 'C', 30, 'first').state;
    m = deallocate(m, 'A').state;
    m = deallocate(m, 'C').state;
    const frag = allocate(m, 'D', 50, 'first');
    expect(frag.ok).toBe(false);
    expect(frag.reason).toMatch(/EXTERNAL FRAGMENTATION/);
    expect(allocate(m, 'E', 200, 'first').reason).toMatch(/Insufficient memory/);
    const st = memoryStats(m);
    expect(st.free).toBe(70);
    expect(st.largestHole).toBe(40);
    expect(st.externalFragmentation).toBeCloseTo(1 - 40 / 70);
  });

  it('merges adjacent holes on free', () => {
    let m = createMemory(100);
    m = allocate(m, 'A', 20, 'first').state;
    m = allocate(m, 'B', 20, 'first').state;
    m = deallocate(m, 'A').state;
    m = deallocate(m, 'B').state;
    expect(m.blocks).toEqual([{ start: 0, size: 100, pid: null }]);
  });

  it('compaction produces one hole and keeps sizes', () => {
    let m = createMemory(100);
    for (const [p, s] of [['A', 20], ['B', 20], ['C', 20]] as const) m = allocate(m, p, s, 'first').state;
    m = deallocate(m, 'B').state;
    const { state, moved } = compact(m);
    expect(moved).toEqual(['C']);
    expect(state.blocks.filter((b) => b.pid === null)).toEqual([{ start: 40, size: 60, pid: null }]);
    expect(allocate(state, 'D', 60, 'first').ok).toBe(true);
  });

  it('fixed partitioning tracks internal fragmentation', () => {
    let m = createMemory(100, 'fixed', [20, 30, 50]);
    m = allocate(m, 'A', 25, 'best').state;
    expect(memoryStats(m).internalFragmentation).toBe(5);
    expect(createMemory.bind(null, 100, 'fixed', [20, 30])).toThrow();
  });

  it('rejects invalid sizes and duplicate pids', () => {
    const m = createMemory(64);
    expect(allocate(m, 'A', 0, 'first').ok).toBe(false);
    const a = allocate(m, 'A', 8, 'first').state;
    expect(allocate(a, 'A', 8, 'first').ok).toBe(false);
  });

  it('records a trace for a request sequence', () => {
    const t = runAllocationSequence(100, [{ op: 'alloc', pid: 'A', size: 40 }, { op: 'alloc', pid: 'B', size: 80 }, { op: 'free', pid: 'A' }], 'first');
    expect(t).toHaveLength(4);
    expect(t[2].state.failed).toEqual(['B']);
  });
});

describe('paging translation', () => {
  const table = [{ frame: 5, valid: true }, { frame: 6, valid: true }, { frame: 1, valid: true }, { frame: null, valid: false }];
  it('translates a logical address', () => {
    const r = translatePaging(1100, 1024, table);
    expect(r).toMatchObject({ ok: true, page: 1, offset: 76, frame: 6, physical: 6 * 1024 + 76 });
  });
  it('detects page faults and invalid pages', () => {
    expect(translatePaging(3 * 1024 + 5, 1024, table).error).toBe('page-fault');
    expect(translatePaging(9000, 1024, table).error).toBe('out-of-range');
    expect(() => translatePaging(10, 1000, table)).toThrow(/power of two/);
    expect(() => translatePaging(-1, 1024, table)).toThrow();
  });
});

describe('segmentation', () => {
  const table = [
    { name: 'code', base: 1400, limit: 1000 },
    { name: 'data', base: 6300, limit: 400 },
    { name: 'stack', base: 4300, limit: 400 },
  ];
  it('translates within the limit', () => expect(translateSegment(table, 2, 53).physical).toBe(4353));
  it('traps beyond the limit', () => {
    const r = translateSegment(table, 1, 400);
    expect(r.ok).toBe(false);
    expect(r.steps.join(' ')).toMatch(/SEGMENTATION FAULT/);
  });
  it('rejects invalid segment numbers', () => expect(translateSegment(table, 7, 0).ok).toBe(false));
  it('validates overlap', () => expect(validateSegments([{ name: 'a', base: 0, limit: 100 }, { name: 'b', base: 50, limit: 100 }], 1000)).toHaveLength(1));
});
