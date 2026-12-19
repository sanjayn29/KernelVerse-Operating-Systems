import { TraceRecorder, type Trace } from '@/types/trace';

export type Matrix = number[][];

export interface BankerInput {
  allocation: Matrix;
  max: Matrix;
  available: number[];
}

export function computeNeed(allocation: Matrix, max: Matrix): Matrix {
  return allocation.map((row, i) => row.map((a, j) => max[i][j] - a));
}

export function validateBanker({ allocation, max, available }: BankerInput): string[] {
  const errors: string[] = [];
  const n = allocation.length;
  const m = available.length;
  if (n === 0) errors.push('At least one process is required.');
  if (m === 0) errors.push('At least one resource type is required.');
  if (max.length !== n) errors.push('Allocation and Max must have the same number of rows.');
  const cells = [...allocation.flat(), ...max.flat(), ...available];
  if (cells.some((x) => !Number.isInteger(x) || x < 0)) errors.push('All values must be non-negative whole numbers.');
  allocation.forEach((row, i) => {
    if (row.length !== m || (max[i] && max[i].length !== m)) errors.push(`Row P${i} has the wrong number of resource columns.`);
    row.forEach((a, j) => {
      if (max[i] && a > max[i][j]) errors.push(`P${i}: allocation of R${j} (${a}) exceeds its maximum claim (${max[i][j]}).`);
    });
  });
  return errors;
}

const leq = (a: number[], b: number[]) => a.every((x, i) => x <= b[i]);
const add = (a: number[], b: number[]) => a.map((x, i) => x + b[i]);
const vec = (a: number[]) => `(${a.join(', ')})`;

export interface SafetyState {
  work: number[];
  finish: boolean[];
  checking: number | null;
  sequence: number[];
  eligible: number[];
}

export interface SafetyResult {
  safe: boolean;
  sequence: number[];
  need: Matrix;
  trace: Trace<SafetyState>;
}

/**
 * Banker's safety algorithm. Scans processes in passes P0..Pn-1 and picks every process whose
 * Need ≤ Work, until no process can proceed in a full pass.
 */
export function bankerSafety(input: BankerInput): SafetyResult {
  const errors = validateBanker(input);
  if (errors.length) throw new Error(errors.join(' '));
  const need = computeNeed(input.allocation, input.max);
  const n = need.length;
  let work = [...input.available];
  const finish = Array(n).fill(false) as boolean[];
  const sequence: number[] = [];
  const rec = new TraceRecorder<SafetyState>();
  const eligibleNow = () => need.map((row, i) => (!finish[i] && leq(row, work) ? i : -1)).filter((i) => i >= 0);
  const snap = (checking: number | null): SafetyState => ({ work: [...work], finish: [...finish], checking, sequence: [...sequence], eligible: eligibleNow() });
  rec.push({ time: 0, state: snap(null), decision: 'Initialise', explanation: `Work = Available = ${vec(work)}. Finish[i] = false for all processes. Need = Max − Allocation is computed for each process.`, line: 1, vars: { Work: vec(work) } });
  let progress = true;
  let pass = 0;
  while (progress && pass < n + 1) {
    progress = false;
    pass++;
    for (let i = 0; i < n; i++) {
      if (finish[i]) continue;
      if (leq(need[i], work)) {
        rec.push({ time: rec.length, state: snap(i), decision: `P${i} can finish`, explanation: `Need[P${i}] = ${vec(need[i])} ≤ Work = ${vec(work)}. P${i} can obtain everything it may still request, run to completion and release its allocation.`, active: [`P${i}`], line: 2, vars: { i, [`Need[P${i}]`]: vec(need[i]), Work: vec(work) } });
        const before = work;
        work = add(work, input.allocation[i]);
        finish[i] = true;
        sequence.push(i);
        progress = true;
        rec.push({ time: rec.length, state: snap(i), decision: `Release P${i}'s resources`, explanation: `Work = Work + Allocation[P${i}] = ${vec(before)} + ${vec(input.allocation[i])} = ${vec(work)}. Finish[P${i}] = true. Safe sequence so far: ⟨${sequence.map((s) => `P${s}`).join(', ')}⟩.`, active: [`P${i}`, 'work'], line: 4, vars: { Work: vec(work), [`Finish[P${i}]`]: true } });
      } else {
        rec.push({ time: rec.length, state: snap(i), decision: `P${i} must wait`, explanation: `Need[P${i}] = ${vec(need[i])} is NOT ≤ Work = ${vec(work)} (resource ${need[i].findIndex((x, j) => x > work[j])} is short). Skip it for now.`, active: [`P${i}`], line: 3, vars: { i, [`Need[P${i}]`]: vec(need[i]), Work: vec(work) } });
      }
    }
  }
  const safe = finish.every(Boolean);
  rec.push({ time: rec.length, state: snap(null), decision: safe ? 'SAFE state' : 'UNSAFE state', explanation: safe ? `All processes can finish. Safe sequence: ⟨${sequence.map((s) => `P${s}`).join(', ')}⟩. The system is in a safe state.` : `No remaining process (${finish.map((f, i) => (f ? null : `P${i}`)).filter(Boolean).join(', ')}) can have its Need satisfied by Work = ${vec(work)}. The state is UNSAFE — a deadlock MAY occur (unsafe does not mean deadlocked yet).`, line: 5 });
  return { safe, sequence, need, trace: rec.done() };
}

export interface RequestOutcome {
  granted: boolean;
  reason: string;
  newState?: BankerInput;
  safety?: SafetyResult;
}

/** Resource-request algorithm. */
export function bankerRequest(input: BankerInput, pid: number, request: number[]): RequestOutcome {
  const errors = validateBanker(input);
  if (errors.length) throw new Error(errors.join(' '));
  if (pid < 0 || pid >= input.allocation.length) throw new Error(`Process P${pid} does not exist.`);
  if (request.length !== input.available.length || request.some((x) => !Number.isInteger(x) || x < 0)) throw new Error('Request must have one non-negative whole number per resource type.');
  const need = computeNeed(input.allocation, input.max);
  if (!leq(request, need[pid])) return { granted: false, reason: `Error: P${pid} requested ${vec(request)} which exceeds its remaining Need ${vec(need[pid])}. A process may not exceed its declared maximum claim.` };
  if (!leq(request, input.available)) return { granted: false, reason: `P${pid} must WAIT: request ${vec(request)} exceeds Available ${vec(input.available)}.` };
  const newState: BankerInput = {
    available: input.available.map((a, j) => a - request[j]),
    allocation: input.allocation.map((row, i) => (i === pid ? row.map((a, j) => a + request[j]) : [...row])),
    max: input.max.map((r) => [...r]),
  };
  const safety = bankerSafety(newState);
  return safety.safe
    ? { granted: true, reason: `Pretend-allocation leaves the system SAFE (sequence ⟨${safety.sequence.map((s) => `P${s}`).join(', ')}⟩) → request GRANTED.`, newState, safety }
    : { granted: false, reason: `Pretend-allocation would leave the system UNSAFE → request DENIED; P${pid} must wait and the old state is restored.`, newState, safety };
}

/** Deadlock detection algorithm for multiple-instance resources (Allocation + Request matrices). */
export function detectDeadlock(allocation: Matrix, request: Matrix, available: number[]): { deadlocked: number[]; order: number[] } {
  const n = allocation.length;
  let work = [...available];
  const finish = allocation.map((row) => row.every((x) => x === 0));
  const order: number[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < n; i++) {
      if (!finish[i] && leq(request[i], work)) {
        work = add(work, allocation[i]);
        finish[i] = true;
        order.push(i);
        progress = true;
      }
    }
  }
  return { deadlocked: finish.map((f, i) => (f ? -1 : i)).filter((i) => i >= 0), order };
}

/* ───────────────────────── Resource Allocation Graph ───────────────────────── */

export interface RagResource {
  id: string;
  instances: number;
}

export interface RagEdge {
  from: string;
  to: string;
  kind: 'request' | 'assignment';
}

export interface RagGraph {
  processes: string[];
  resources: RagResource[];
  edges: RagEdge[];
}

export function validateRag(g: RagGraph): string[] {
  const errors: string[] = [];
  for (const r of g.resources) {
    const assigned = g.edges.filter((e) => e.kind === 'assignment' && e.from === r.id).length;
    if (assigned > r.instances) errors.push(`${r.id} has ${r.instances} instance(s) but ${assigned} assignment edge(s).`);
  }
  return errors;
}

/** Finds one directed cycle (list of node ids) or null. */
export function findCycle(g: RagGraph): string[] | null {
  const adj = new Map<string, string[]>();
  for (const e of g.edges) adj.set(e.from, [...(adj.get(e.from) ?? []), e.to]);
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  let found: string[] | null = null;
  const dfs = (u: string): boolean => {
    color.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      if (color.get(v) === 1) {
        found = [...stack.slice(stack.indexOf(v)), v];
        return true;
      }
      if (!color.get(v) && dfs(v)) return true;
    }
    stack.pop();
    color.set(u, 2);
    return false;
  };
  const nodes = [...g.processes, ...g.resources.map((r) => r.id)];
  for (const u of nodes) if (!color.get(u) && dfs(u)) break;
  return found;
}

export interface RagAnalysis {
  cycle: string[] | null;
  deadlocked: string[];
  singleInstance: boolean;
  verdict: 'no-cycle' | 'cycle-deadlock' | 'cycle-no-deadlock';
  explanation: string;
  reductionOrder: string[];
}

/** Uses graph reduction (the detection algorithm) to confirm deadlock, distinguishing it from a mere cycle. */
export function analyzeRag(g: RagGraph): RagAnalysis {
  const cycle = findCycle(g);
  const P = g.processes;
  const R = g.resources;
  const allocation = P.map((p) => R.map((r) => g.edges.filter((e) => e.kind === 'assignment' && e.from === r.id && e.to === p).length));
  const request = P.map((p) => R.map((r) => g.edges.filter((e) => e.kind === 'request' && e.from === p && e.to === r.id).length));
  const available = R.map((r, j) => r.instances - allocation.reduce((s, row) => s + row[j], 0));
  const { deadlocked, order } = detectDeadlock(allocation, request, available);
  const singleInstance = R.every((r) => r.instances === 1);
  const dl = deadlocked.map((i) => P[i]);
  let verdict: RagAnalysis['verdict'];
  let explanation: string;
  if (!cycle) {
    verdict = 'no-cycle';
    explanation = 'The graph has no cycle, so there is no deadlock (a cycle is a necessary condition).';
  } else if (dl.length) {
    verdict = 'cycle-deadlock';
    explanation = singleInstance
      ? `Cycle ${cycle.join(' → ')} found. Every resource has a single instance, so a cycle is both necessary and sufficient: ${dl.join(', ')} are deadlocked.`
      : `Cycle ${cycle.join(' → ')} found, and graph reduction confirms that ${dl.join(', ')} can never have their requests satisfied — deadlock.`;
  } else {
    verdict = 'cycle-no-deadlock';
    explanation = `Cycle ${cycle.join(' → ')} exists, but some resources have multiple instances. Graph reduction finishes every process (order: ${order.map((i) => P[i]).join(' → ')}), so there is NO deadlock. With multiple instances, a cycle is necessary but not sufficient.`;
  }
  return { cycle, deadlocked: dl, singleInstance, verdict, explanation, reductionOrder: order.map((i) => P[i]) };
}

export const BANKER_PSEUDOCODE = [
  'Work ← Available; Finish[i] ← false for all i',
  'find i such that Finish[i] = false and Need[i] ≤ Work',
  '    (if none can be found, go to step 5)',
  'Work ← Work + Allocation[i]; Finish[i] ← true; go to step 2',
  'if Finish[i] = true for all i → SAFE, else UNSAFE',
];

export const TEXTBOOK_BANKER: BankerInput = {
  allocation: [[0, 1, 0], [2, 0, 0], [3, 0, 2], [2, 1, 1], [0, 0, 2]],
  max: [[7, 5, 3], [3, 2, 2], [9, 0, 2], [2, 2, 2], [4, 3, 3]],
  available: [3, 3, 2],
};
