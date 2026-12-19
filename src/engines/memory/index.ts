import { TraceRecorder, type Trace } from '@/types/trace';

/* ───────────────────────── Contiguous allocation ───────────────────────── */

export type FitStrategy = 'first' | 'best' | 'worst' | 'next';

export const FIT_INFO: Record<FitStrategy, { name: string; rule: string }> = {
  first: { name: 'First Fit', rule: 'Scan holes from the lowest address and take the first hole large enough.' },
  best: { name: 'Best Fit', rule: 'Take the smallest hole that is large enough (leaves the smallest leftover).' },
  worst: { name: 'Worst Fit', rule: 'Take the largest hole (leaves the largest leftover, hoping it stays usable).' },
  next: { name: 'Next Fit', rule: 'Like First Fit, but resume scanning from where the previous allocation ended, wrapping around.' },
};

export interface Block {
  start: number;
  size: number;
  pid: string | null;
  /** For fixed partitioning: the size actually requested by the process */
  used?: number;
}

export interface MemoryState {
  total: number;
  blocks: Block[];
  nextPtr: number;
  mode: 'variable' | 'fixed';
}

export interface AllocOutcome {
  ok: boolean;
  state: MemoryState;
  chosen?: Block;
  candidates: Block[];
  reason: string;
}

export function createMemory(total: number, mode: 'variable' | 'fixed' = 'variable', partitions?: number[]): MemoryState {
  if (!Number.isInteger(total) || total < 16 || total > 4096) throw new Error('Memory size must be a whole number between 16 and 4096 KB.');
  if (mode === 'fixed') {
    const parts = partitions ?? [];
    if (!parts.length || parts.some((p) => !Number.isInteger(p) || p <= 0)) throw new Error('Fixed partitioning needs positive partition sizes.');
    if (parts.reduce((a, b) => a + b, 0) !== total) throw new Error('Partition sizes must add up to the total memory size.');
    let s = 0;
    return { total, mode, nextPtr: 0, blocks: parts.map((size) => { const b = { start: s, size, pid: null }; s += size; return b; }) };
  }
  return { total, mode, nextPtr: 0, blocks: [{ start: 0, size: total, pid: null }] };
}

const clone = (m: MemoryState): MemoryState => ({ ...m, blocks: m.blocks.map((b) => ({ ...b })) });

export function holes(m: MemoryState): Block[] {
  return m.blocks.filter((b) => b.pid === null);
}

export function allocate(mem: MemoryState, pid: string, size: number, strategy: FitStrategy): AllocOutcome {
  if (!Number.isInteger(size) || size <= 0) return { ok: false, state: mem, candidates: [], reason: 'Process size must be a positive whole number.' };
  if (mem.blocks.some((b) => b.pid === pid)) return { ok: false, state: mem, candidates: [], reason: `${pid} is already in memory.` };
  const m = clone(mem);
  const free = holes(m);
  const candidates = free.filter((h) => h.size >= size);
  const totalFree = free.reduce((a, b) => a + b.size, 0);
  if (!candidates.length) {
    const reason = totalFree >= size && m.mode === 'variable'
      ? `No single hole can hold ${size} KB, although ${totalFree} KB is free in total. This is EXTERNAL FRAGMENTATION — compaction would solve it.`
      : m.mode === 'fixed' && free.length
        ? `No free partition is large enough for ${size} KB.`
        : `Insufficient memory: ${size} KB requested, only ${totalFree} KB free.`;
    return { ok: false, state: mem, candidates, reason };
  }
  let chosen: Block;
  switch (strategy) {
    case 'first':
      chosen = candidates[0];
      break;
    case 'best':
      chosen = candidates.reduce((a, b) => (b.size < a.size ? b : a));
      break;
    case 'worst':
      chosen = candidates.reduce((a, b) => (b.size > a.size ? b : a));
      break;
    case 'next': {
      const after = candidates.filter((h) => h.start + h.size > m.nextPtr);
      chosen = after.length ? after[0] : candidates[0];
      break;
    }
  }
  const idx = m.blocks.indexOf(chosen);
  if (m.mode === 'fixed') {
    m.blocks[idx] = { ...chosen, pid, used: size };
  } else {
    const parts: Block[] = [{ start: chosen.start, size, pid }];
    if (chosen.size > size) parts.push({ start: chosen.start + size, size: chosen.size - size, pid: null });
    m.blocks.splice(idx, 1, ...parts);
  }
  m.nextPtr = chosen.start + size;
  const leftover = chosen.size - size;
  const reason = `${FIT_INFO[strategy].name}: holes large enough = [${candidates.map((c) => `${c.size}@${c.start}`).join(', ')}]. Chose the ${chosen.size} KB hole at address ${chosen.start}. ${m.mode === 'fixed' ? `Internal fragmentation: ${leftover} KB wasted inside the partition.` : leftover ? `${leftover} KB remain as a new hole.` : 'Exact fit — no hole left.'}`;
  return { ok: true, state: m, chosen: { ...chosen }, candidates, reason };
}

export function deallocate(mem: MemoryState, pid: string): { state: MemoryState; freed: number } {
  const m = clone(mem);
  let freed = 0;
  m.blocks = m.blocks.map((b) => {
    if (b.pid === pid) {
      freed += b.size;
      return { start: b.start, size: b.size, pid: null };
    }
    return b;
  });
  if (m.mode === 'variable') m.blocks = mergeHoles(m.blocks);
  return { state: m, freed };
}

export function mergeHoles(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    const last = out[out.length - 1];
    if (last && last.pid === null && b.pid === null) last.size += b.size;
    else out.push({ ...b });
  }
  return out;
}

/** Moves all allocated blocks to low memory, leaving one large hole at the top. */
export function compact(mem: MemoryState): { state: MemoryState; moved: string[] } {
  if (mem.mode === 'fixed') return { state: mem, moved: [] };
  const m = clone(mem);
  let addr = 0;
  const moved: string[] = [];
  const used = m.blocks.filter((b) => b.pid !== null).map((b) => {
    if (b.start !== addr) moved.push(b.pid!);
    const nb = { ...b, start: addr };
    addr += b.size;
    return nb;
  });
  m.blocks = addr < m.total ? [...used, { start: addr, size: m.total - addr, pid: null }] : used;
  m.nextPtr = 0;
  return { state: m, moved };
}

export interface MemoryStats {
  used: number;
  free: number;
  holes: number;
  largestHole: number;
  utilization: number;
  externalFragmentation: number;
  internalFragmentation: number;
}

export function memoryStats(m: MemoryState): MemoryStats {
  const free = holes(m);
  const freeTotal = free.reduce((a, b) => a + b.size, 0);
  const largest = free.reduce((a, b) => Math.max(a, b.size), 0);
  const internal = m.mode === 'fixed' ? m.blocks.filter((b) => b.pid).reduce((a, b) => a + (b.size - (b.used ?? b.size)), 0) : 0;
  const used = m.total - freeTotal - internal;
  return {
    used,
    free: freeTotal,
    holes: free.length,
    largestHole: largest,
    utilization: used / m.total,
    externalFragmentation: m.mode === 'variable' && freeTotal > 0 ? 1 - largest / freeTotal : 0,
    internalFragmentation: internal,
  };
}

export interface AllocRequest {
  op: 'alloc' | 'free';
  pid: string;
  size?: number;
}

/** Runs a sequence of allocate/free requests and records a trace for animation. */
export function runAllocationSequence(total: number, requests: AllocRequest[], strategy: FitStrategy): Trace<MemoryState & { failed: string[] }> {
  const rec = new TraceRecorder<MemoryState & { failed: string[] }>();
  let m = createMemory(total);
  const failed: string[] = [];
  rec.push({ time: 0, state: { ...m, failed: [] }, decision: 'Empty memory', explanation: `${total} KB of free memory. Strategy: ${FIT_INFO[strategy].name} — ${FIT_INFO[strategy].rule}`, line: 1 });
  requests.forEach((r, i) => {
    if (r.op === 'alloc') {
      const out = allocate(m, r.pid, r.size ?? 0, strategy);
      if (out.ok) m = out.state;
      else failed.push(r.pid);
      rec.push({ time: i + 1, state: { ...m, failed: [...failed] }, decision: out.ok ? `Allocate ${r.pid} (${r.size} KB)` : `${r.pid} cannot be placed`, explanation: out.reason, active: [r.pid], line: out.ok ? 3 : 4 });
    } else {
      const out = deallocate(m, r.pid);
      m = out.state;
      rec.push({ time: i + 1, state: { ...m, failed: [...failed] }, decision: `Free ${r.pid}`, explanation: out.freed ? `${r.pid} terminates; its ${out.freed} KB become a hole and merge with adjacent holes.` : `${r.pid} was not in memory.`, active: [r.pid], line: 5 });
    }
  });
  return rec.done();
}

/* ───────────────────────── Paging ───────────────────────── */

export interface PageTableEntry {
  frame: number | null;
  valid: boolean;
}

export interface PagingTranslation {
  ok: boolean;
  logical: number;
  page: number;
  offset: number;
  frame: number | null;
  physical: number | null;
  error?: 'invalid-page' | 'page-fault' | 'out-of-range';
  steps: string[];
}

export function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

export function translatePaging(logical: number, pageSize: number, table: PageTableEntry[]): PagingTranslation {
  if (!isPowerOfTwo(pageSize)) throw new Error('Page size must be a power of two.');
  if (!Number.isInteger(logical) || logical < 0) throw new Error('Logical address must be a non-negative whole number.');
  const page = Math.floor(logical / pageSize);
  const offset = logical % pageSize;
  const offsetBits = Math.log2(pageSize);
  const steps = [
    `Page size = ${pageSize} bytes = 2^${offsetBits} → the low ${offsetBits} bits are the offset.`,
    `Page number p = ⌊${logical} / ${pageSize}⌋ = ${page}`,
    `Offset d = ${logical} mod ${pageSize} = ${offset}`,
  ];
  if (page >= table.length) {
    steps.push(`Page ${page} is beyond the page table (length ${table.length}) → trap: invalid memory reference.`);
    return { ok: false, logical, page, offset, frame: null, physical: null, error: 'out-of-range', steps };
  }
  const e = table[page];
  if (!e.valid || e.frame === null) {
    steps.push(`Page table[${page}] has valid bit = 0 → PAGE FAULT. The OS must bring page ${page} in from disk.`);
    return { ok: false, logical, page, offset, frame: null, physical: null, error: 'page-fault', steps };
  }
  const physical = e.frame * pageSize + offset;
  steps.push(`Page table[${page}] → frame f = ${e.frame}`);
  steps.push(`Physical address = f × page size + d = ${e.frame} × ${pageSize} + ${offset} = ${physical}`);
  return { ok: true, logical, page, offset, frame: e.frame, physical, steps };
}

/* ───────────────────────── Segmentation ───────────────────────── */

export interface Segment {
  name: string;
  base: number;
  limit: number;
}

export interface SegTranslation {
  ok: boolean;
  physical: number | null;
  steps: string[];
}

export function translateSegment(table: Segment[], seg: number, offset: number): SegTranslation {
  if (!Number.isInteger(seg) || seg < 0 || seg >= table.length) return { ok: false, physical: null, steps: [`Segment ${seg} does not exist (table has ${table.length} entries) → trap: invalid segment.`] };
  if (!Number.isInteger(offset) || offset < 0) return { ok: false, physical: null, steps: ['Offset must be a non-negative whole number.'] };
  const s = table[seg];
  const steps = [`Segment ${seg} (${s.name}): base = ${s.base}, limit = ${s.limit}`, `Check offset < limit: ${offset} < ${s.limit} ?`];
  if (offset >= s.limit) {
    steps.push(`No — ${offset} ≥ ${s.limit}. Trap to the OS: SEGMENTATION FAULT (addressing beyond the end of the segment).`);
    return { ok: false, physical: null, steps };
  }
  steps.push(`Yes → physical address = base + offset = ${s.base} + ${offset} = ${s.base + offset}`);
  return { ok: true, physical: s.base + offset, steps };
}

export function validateSegments(table: Segment[], memSize: number): string[] {
  const errors: string[] = [];
  table.forEach((s, i) => {
    if (s.base < 0 || s.limit <= 0) errors.push(`Segment ${i}: base must be ≥ 0 and limit > 0.`);
    if (s.base + s.limit > memSize) errors.push(`Segment ${i} (${s.name}) extends beyond physical memory (${memSize}).`);
    table.forEach((o, j) => {
      if (j > i && s.base < o.base + o.limit && o.base < s.base + s.limit) errors.push(`Segments ${s.name} and ${o.name} overlap in physical memory.`);
    });
  });
  return errors;
}
