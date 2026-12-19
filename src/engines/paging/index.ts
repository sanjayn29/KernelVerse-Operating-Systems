import { TraceRecorder, type Trace } from '@/types/trace';

/**
 * Page replacement engine.
 * Conventions:
 *  - Frames fill left-to-right while empty frames exist.
 *  - OPT ties (several pages never used again / same next use) → lowest frame index.
 *  - LFU: counts references while resident (count resets on eviction); ties → page loaded earliest (FIFO).
 *  - Second Chance / Clock: a newly loaded page gets reference bit 0; a hit sets it to 1.
 */

export type ReplacementAlgorithm = 'FIFO' | 'LRU' | 'OPT' | 'LFU' | 'SECOND_CHANCE' | 'CLOCK';

export const REPLACEMENT_ALGORITHMS: { id: ReplacementAlgorithm; name: string; short: string }[] = [
  { id: 'FIFO', name: 'First In First Out', short: 'FIFO' },
  { id: 'LRU', name: 'Least Recently Used', short: 'LRU' },
  { id: 'OPT', name: 'Optimal', short: 'OPT' },
  { id: 'LFU', name: 'Least Frequently Used', short: 'LFU' },
  { id: 'SECOND_CHANCE', name: 'Second Chance', short: '2nd Chance' },
  { id: 'CLOCK', name: 'Clock', short: 'Clock' },
];

export interface ReplacementState {
  index: number;
  ref: number;
  frames: (number | null)[];
  hit: boolean;
  victim: number | null;
  victimFrame: number | null;
  refBits: number[];
  counts: number[];
  pointer: number | null;
  queue: number[];
  faults: number;
  hits: number;
}

export interface ReplacementResult {
  algorithm: ReplacementAlgorithm;
  faults: number;
  hits: number;
  hitRatio: number;
  steps: ReplacementState[];
  trace: Trace<ReplacementState>;
}

export function validateReferenceString(refs: number[], frames: number): string[] {
  const errors: string[] = [];
  if (!refs.length) errors.push('Enter at least one page reference.');
  if (refs.length > 60) errors.push('At most 60 references are supported.');
  if (refs.some((r) => !Number.isInteger(r) || r < 0 || r > 99)) errors.push('Page numbers must be whole numbers from 0 to 99.');
  if (!Number.isInteger(frames) || frames < 1 || frames > 10) errors.push('Frame count must be between 1 and 10.');
  return errors;
}

export function runReplacement(algorithm: ReplacementAlgorithm, refs: number[], frameCount: number): ReplacementResult {
  const errors = validateReferenceString(refs, frameCount);
  if (errors.length) throw new Error(errors.join(' '));
  const frames: (number | null)[] = Array(frameCount).fill(null);
  const loadTime: number[] = Array(frameCount).fill(-1);
  const lastUse: number[] = Array(frameCount).fill(-1);
  const counts: number[] = Array(frameCount).fill(0);
  const refBits: number[] = Array(frameCount).fill(0);
  let fifoQueue: number[] = []; // frame indices in load order (for FIFO / second chance)
  let pointer = 0;
  let faults = 0;
  let hits = 0;
  const steps: ReplacementState[] = [];
  const rec = new TraceRecorder<ReplacementState>();

  refs.forEach((ref, t) => {
    const f = frames.indexOf(ref);
    let victim: number | null = null;
    let victimFrame: number | null = null;
    let reason: string;
    const hit = f >= 0;
    if (hit) {
      hits += 1;
      lastUse[f] = t;
      counts[f] += 1;
      refBits[f] = 1;
      reason = `Page ${ref} is already in frame ${f} → HIT.${algorithm === 'SECOND_CHANCE' || algorithm === 'CLOCK' ? ` Its reference bit is set to 1.` : algorithm === 'LRU' ? ' It becomes the most recently used page.' : algorithm === 'LFU' ? ` Its use count becomes ${counts[f]}.` : ''}`;
    } else {
      faults += 1;
      const empty = frames.indexOf(null);
      let target: number;
      if (empty >= 0) {
        target = empty;
        reason = `Page ${ref} is not in memory → PAGE FAULT. Frame ${empty} is empty, so no replacement is needed.`;
      } else {
        switch (algorithm) {
          case 'FIFO': {
            target = fifoQueue[0];
            reason = `PAGE FAULT. FIFO evicts the page loaded earliest: page ${frames[target]} (loaded at step ${loadTime[target] + 1}).`;
            break;
          }
          case 'LRU': {
            target = lastUse.indexOf(Math.min(...lastUse));
            reason = `PAGE FAULT. LRU evicts the page unused for the longest time: page ${frames[target]} (last used at step ${lastUse[target] + 1}).`;
            break;
          }
          case 'OPT': {
            const nextUse = frames.map((p) => {
              const k = refs.indexOf(p as number, t + 1);
              return k < 0 ? Infinity : k;
            });
            const far = Math.max(...nextUse);
            target = nextUse.indexOf(far);
            reason = `PAGE FAULT. OPT looks ahead: next uses = [${frames.map((p, i) => `${p}:${nextUse[i] === Infinity ? 'never' : `step ${nextUse[i] + 1}`}`).join(', ')}]. Evict page ${frames[target]}, ${far === Infinity ? 'which is never used again' : 'whose next use is farthest away'}.`;
            break;
          }
          case 'LFU': {
            const minC = Math.min(...counts);
            const cands = counts.map((c, i) => (c === minC ? i : -1)).filter((i) => i >= 0);
            target = cands.reduce((a, b) => (loadTime[b] < loadTime[a] ? b : a));
            reason = `PAGE FAULT. LFU counts = [${frames.map((p, i) => `${p}:${counts[i]}`).join(', ')}]. Evict page ${frames[target]} with the lowest count (${minC})${cands.length > 1 ? ', tie broken by earliest load (FIFO)' : ''}.`;
            break;
          }
          case 'SECOND_CHANCE': {
            const skipped: number[] = [];
            let guard = 0;
            while (refBits[fifoQueue[0]] === 1 && guard++ < frameCount * 2) {
              const fr = fifoQueue.shift()!;
              refBits[fr] = 0;
              skipped.push(frames[fr] as number);
              fifoQueue.push(fr);
            }
            target = fifoQueue[0];
            reason = `PAGE FAULT. Second Chance checks the oldest page.${skipped.length ? ` Pages ${skipped.join(', ')} had reference bit 1: bit cleared and moved to the back of the queue (second chance).` : ''} Page ${frames[target]} has reference bit 0 → evicted.`;
            break;
          }
          case 'CLOCK': {
            const skipped: number[] = [];
            let guard = 0;
            while (refBits[pointer] === 1 && guard++ < frameCount * 2) {
              refBits[pointer] = 0;
              skipped.push(frames[pointer] as number);
              pointer = (pointer + 1) % frameCount;
            }
            target = pointer;
            reason = `PAGE FAULT. The clock hand sweeps.${skipped.length ? ` Pages ${skipped.join(', ')} had bit 1 → cleared.` : ''} The hand stops at frame ${target} (page ${frames[target]}, bit 0) → evicted.`;
            break;
          }
        }
        victim = frames[target];
        victimFrame = target;
      }
      frames[target] = ref;
      loadTime[target] = t;
      lastUse[target] = t;
      counts[target] = 1;
      refBits[target] = 0;
      fifoQueue = fifoQueue.filter((x) => x !== target);
      fifoQueue.push(target);
      if (algorithm === 'CLOCK') pointer = (target + 1) % frameCount;
    }
    const state: ReplacementState = {
      index: t,
      ref,
      frames: [...frames],
      hit,
      victim,
      victimFrame,
      refBits: [...refBits],
      counts: [...counts],
      pointer: algorithm === 'CLOCK' ? pointer : null,
      queue: fifoQueue.map((fr) => frames[fr] as number),
      faults,
      hits,
    };
    steps.push(state);
    rec.push({ time: t, state, decision: hit ? `Hit ${ref}` : victim !== null ? `Fault ${ref} — evict ${victim}` : `Fault ${ref}`, explanation: reason, active: [`page-${ref}`], line: hit ? 2 : victim === null ? 3 : 4, vars: { ref, faults, hits } });
  });
  return { algorithm, faults, hits, hitRatio: hits / refs.length, steps, trace: rec.done() };
}

export function compareReplacement(refs: number[], frames: number): ReplacementResult[] {
  return REPLACEMENT_ALGORITHMS.map((a) => runReplacement(a.id, refs, frames));
}

/** Runs FIFO for every frame count 1..maxFrames and reports any Belady anomaly (more frames → more faults). */
export function beladyCheck(refs: number[], maxFrames: number, algorithm: ReplacementAlgorithm = 'FIFO'): { frames: number; faults: number }[] {
  return Array.from({ length: maxFrames }, (_, i) => ({ frames: i + 1, faults: runReplacement(algorithm, refs, i + 1).faults }));
}

export function findAnomalies(series: { frames: number; faults: number }[]): number[] {
  const res: number[] = [];
  for (let i = 1; i < series.length; i++) if (series[i].faults > series[i - 1].faults) res.push(series[i].frames);
  return res;
}

export const BELADY_STRING = [1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5];
export const TEXTBOOK_STRING = [7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0, 1, 7, 0, 1];

export const REPLACEMENT_PSEUDOCODE = [
  'for each page reference r:',
  '    if r is in a frame: HIT (update recency / count / reference bit)',
  '    else PAGE FAULT: if a free frame exists, load r there',
  '        else choose victim by algorithm rule, replace it with r',
];

/* ───────────────────────── TLB & effective access time ───────────────────────── */

export interface TlbConfig {
  tlbSize: number;
  frames: number;
  tlbTime: number; // ns
  memTime: number; // ns
  faultTime: number; // ns (page fault service time)
}

export type TlbOutcome = 'tlb-hit' | 'tlb-miss' | 'page-fault';

export interface TlbState {
  page: number;
  outcome: TlbOutcome;
  tlb: { page: number; frame: number }[];
  pageTable: Record<number, number>;
  frames: (number | null)[];
  time: number;
  counts: { tlbHit: number; tlbMiss: number; fault: number };
}

/**
 * Simulates CPU → TLB → page table → memory for a page reference sequence.
 * TLB replacement: LRU. Frame replacement on fault: FIFO. Page table is single-level.
 * Access time per reference: TLB hit = t + m; TLB miss = t + 2m; page fault = t + 2m + fault service.
 */
export function simulateTlb(pages: number[], cfg: TlbConfig): { trace: Trace<TlbState>; totalTime: number; counts: TlbState['counts']; avgTime: number } {
  if (!pages.length) throw new Error('Enter at least one page reference.');
  if (cfg.tlbSize < 1 || cfg.tlbSize > 8) throw new Error('TLB size must be 1–8 entries.');
  if (cfg.frames < 1 || cfg.frames > 10) throw new Error('Frame count must be 1–10.');
  let tlb: { page: number; frame: number }[] = [];
  const pageTable: Record<number, number> = {};
  const frames: (number | null)[] = Array(cfg.frames).fill(null);
  const fifo: number[] = [];
  const counts = { tlbHit: 0, tlbMiss: 0, fault: 0 };
  let total = 0;
  const rec = new TraceRecorder<TlbState>();
  pages.forEach((p, i) => {
    let outcome: TlbOutcome;
    let time: number;
    let ex: string;
    const inTlb = tlb.find((e) => e.page === p);
    if (inTlb) {
      outcome = 'tlb-hit';
      counts.tlbHit += 1;
      time = cfg.tlbTime + cfg.memTime;
      tlb = [...tlb.filter((e) => e !== inTlb), inTlb];
      ex = `Page ${p} found in the TLB → frame ${inTlb.frame}. Time = TLB (${cfg.tlbTime}) + memory (${cfg.memTime}) = ${time} ns.`;
    } else if (pageTable[p] !== undefined) {
      outcome = 'tlb-miss';
      counts.tlbMiss += 1;
      time = cfg.tlbTime + 2 * cfg.memTime;
      ex = `TLB miss. The page table (in memory) says page ${p} → frame ${pageTable[p]}. Time = ${cfg.tlbTime} + ${cfg.memTime} (page table) + ${cfg.memTime} (data) = ${time} ns. Entry added to the TLB.`;
      tlb.push({ page: p, frame: pageTable[p] });
    } else {
      outcome = 'page-fault';
      counts.fault += 1;
      counts.tlbMiss += 1;
      let frame = frames.indexOf(null);
      let evicted = '';
      if (frame < 0) {
        frame = fifo.shift()!;
        const old = frames[frame]!;
        delete pageTable[old];
        tlb = tlb.filter((e) => e.page !== old);
        evicted = ` Page ${old} was evicted from frame ${frame} (FIFO) and removed from the TLB.`;
      }
      frames[frame] = p;
      fifo.push(frame);
      pageTable[p] = frame;
      tlb.push({ page: p, frame });
      time = cfg.tlbTime + 2 * cfg.memTime + cfg.faultTime;
      ex = `TLB miss and the page table entry is invalid → PAGE FAULT. The OS loads page ${p} from disk into frame ${frame}.${evicted} Time ≈ ${cfg.tlbTime} + 2×${cfg.memTime} + ${cfg.faultTime} (fault service) = ${time} ns.`;
    }
    if (tlb.length > cfg.tlbSize) tlb.shift();
    total += time;
    rec.push({ time: i, state: { page: p, outcome, tlb: tlb.map((e) => ({ ...e })), pageTable: { ...pageTable }, frames: [...frames], time, counts: { ...counts } }, decision: outcome === 'tlb-hit' ? `TLB hit (page ${p})` : outcome === 'tlb-miss' ? `TLB miss (page ${p})` : `Page fault (page ${p})`, explanation: ex, active: outcome === 'tlb-hit' ? ['cpu', 'tlb', 'mem'] : outcome === 'tlb-miss' ? ['cpu', 'tlb', 'pt', 'mem'] : ['cpu', 'tlb', 'pt', 'disk', 'mem'], vars: { page: p, access_ns: time } });
  });
  return { trace: rec.done(), totalTime: total, counts, avgTime: total / pages.length };
}

/** EAT = h(t + m) + (1 − h)(t + 2m) */
export function effectiveAccessTime(hitRatio: number, tlbTime: number, memTime: number): number {
  return hitRatio * (tlbTime + memTime) + (1 - hitRatio) * (tlbTime + 2 * memTime);
}

/** EAT with page faults = (1 − p) × ma + p × fault service time */
export function eatWithFaults(faultRate: number, memAccess: number, faultService: number): number {
  return (1 - faultRate) * memAccess + faultRate * faultService;
}

/** Working set W(t, Δ) for each t. */
export function workingSets(refs: number[], delta: number): number[][] {
  return refs.map((_, t) => [...new Set(refs.slice(Math.max(0, t - delta + 1), t + 1))].sort((a, b) => a - b));
}
