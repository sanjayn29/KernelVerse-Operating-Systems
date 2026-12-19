import { TraceRecorder, type Trace } from '@/types/trace';

/**
 * Disk scheduling engine.
 * Conventions:
 *  - Cylinders are numbered 0 … cylinders − 1.
 *  - SSTF ties → the request that appears earlier in the queue.
 *  - SCAN / C-SCAN travel to the physical end (0 or cylinders − 1) even if no request is there.
 *  - The C-SCAN / C-LOOK return sweep is counted in total head movement by default
 *    (`countReturn`). Some textbooks exclude it; toggle to compare.
 */

export type DiskAlgorithm = 'FCFS' | 'SSTF' | 'SCAN' | 'CSCAN' | 'LOOK' | 'CLOOK';
export type Direction = 'up' | 'down';

export const DISK_ALGORITHMS: { id: DiskAlgorithm; name: string }[] = [
  { id: 'FCFS', name: 'First Come First Serve' },
  { id: 'SSTF', name: 'Shortest Seek Time First' },
  { id: 'SCAN', name: 'SCAN (Elevator)' },
  { id: 'CSCAN', name: 'Circular SCAN' },
  { id: 'LOOK', name: 'LOOK' },
  { id: 'CLOOK', name: 'Circular LOOK' },
];

export interface DiskInput {
  requests: number[];
  head: number;
  cylinders: number;
  direction: Direction;
  countReturn?: boolean;
}

export interface DiskState {
  head: number;
  served: number[];
  pending: number[];
  movement: number;
  path: number[];
  jump: boolean;
}

export interface DiskResult {
  algorithm: DiskAlgorithm;
  path: number[]; // head positions including the start
  order: number[]; // requests in service order
  totalMovement: number;
  averageMovement: number;
  trace: Trace<DiskState>;
}

export function validateDisk(input: DiskInput): string[] {
  const e: string[] = [];
  if (!Number.isInteger(input.cylinders) || input.cylinders < 10 || input.cylinders > 10000) e.push('Cylinder count must be 10–10000.');
  if (!input.requests.length) e.push('Enter at least one request.');
  if (input.requests.length > 40) e.push('At most 40 requests are supported.');
  const bad = input.requests.filter((r) => !Number.isInteger(r) || r < 0 || r >= input.cylinders);
  if (bad.length) e.push(`Invalid cylinder value(s): ${bad.join(', ')}. Valid range is 0–${input.cylinders - 1}.`);
  if (!Number.isInteger(input.head) || input.head < 0 || input.head >= input.cylinders) e.push(`Initial head position must be within 0–${input.cylinders - 1}.`);
  return e;
}

export function runDisk(algorithm: DiskAlgorithm, input: DiskInput): DiskResult {
  const errors = validateDisk(input);
  if (errors.length) throw new Error(errors.join(' '));
  const { head, cylinders, direction } = input;
  const countReturn = input.countReturn ?? true;
  const max = cylinders - 1;
  const reqs = [...input.requests];
  const path: number[] = [head];
  const order: number[] = [];
  const jumps = new Set<number>(); // path indices reached by a non-servicing return jump

  const up = reqs.filter((r) => r >= head).sort((a, b) => a - b);
  const down = reqs.filter((r) => r < head).sort((a, b) => b - a);
  const upInc = reqs.filter((r) => r > head).sort((a, b) => a - b);
  const downInc = reqs.filter((r) => r <= head).sort((a, b) => b - a);

  switch (algorithm) {
    case 'FCFS':
      order.push(...reqs);
      path.push(...reqs);
      break;
    case 'SSTF': {
      const pending = [...reqs];
      let cur = head;
      while (pending.length) {
        let best = 0;
        for (let i = 1; i < pending.length; i++) if (Math.abs(pending[i] - cur) < Math.abs(pending[best] - cur)) best = i;
        cur = pending.splice(best, 1)[0];
        order.push(cur);
        path.push(cur);
      }
      break;
    }
    case 'SCAN':
    case 'LOOK': {
      const first = direction === 'up' ? up : downInc;
      const second = direction === 'up' ? down : upInc;
      order.push(...first);
      path.push(...first);
      if (second.length) {
        if (algorithm === 'SCAN') {
          const end = direction === 'up' ? max : 0;
          if (path[path.length - 1] !== end) path.push(end);
        }
        order.push(...second);
        path.push(...second);
      }
      // If no requests remain behind the head, SCAN stops at the last request instead of sweeping to the end.
      break;
    }
    case 'CSCAN':
    case 'CLOOK': {
      const first = direction === 'up' ? up : downInc;
      const rest = direction === 'up' ? [...down].sort((a, b) => a - b) : [...upInc].sort((a, b) => b - a);
      order.push(...first);
      path.push(...first);
      if (rest.length) {
        if (algorithm === 'CSCAN') {
          const end = direction === 'up' ? max : 0;
          const start = direction === 'up' ? 0 : max;
          if (path[path.length - 1] !== end) path.push(end);
          path.push(start);
          jumps.add(path.length - 1);
        } else {
          path.push(rest[0]);
          jumps.add(path.length - 1);
          rest.shift();
          order.push(path[path.length - 1]);
        }
        order.push(...rest);
        path.push(...rest);
      }
      break;
    }
  }

  let total = 0;
  const rec = new TraceRecorder<DiskState>();
  const served: number[] = [];
  const pending = [...reqs];
  rec.push({ time: 0, state: { head, served: [], pending: [...pending], movement: 0, path: [head], jump: false }, decision: 'Start', explanation: `Head at cylinder ${head}${algorithm !== 'FCFS' && algorithm !== 'SSTF' ? `, moving ${direction === 'up' ? 'toward higher cylinders' : 'toward cylinder 0'}` : ''}. ${pending.length} pending requests.`, line: 1 });
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1];
    const to = path[i];
    const dist = Math.abs(to - from);
    const isJump = jumps.has(i) && algorithm === 'CSCAN';
    const isClookJump = jumps.has(i) && algorithm === 'CLOOK';
    if (!isJump || countReturn) total += dist;
    const k = pending.indexOf(to);
    const servicing = k >= 0 && !(isJump);
    if (servicing) {
      pending.splice(k, 1);
      served.push(to);
    }
    let ex: string;
    if (isJump) ex = `C-SCAN returns from ${from} to ${to} without servicing requests on the way${countReturn ? ` (${dist} cylinders counted)` : ' (return not counted)'}.`;
    else if (isClookJump) ex = `C-LOOK jumps from ${from} back to the lowest pending request ${to}${countReturn ? ` (${dist} cylinders counted)` : ' (return not counted)'} and services it.`;
    else if (!servicing) ex = `${algorithm} continues to the disk end (${to}) before reversing — ${dist} cylinders.`;
    else if (algorithm === 'SSTF') ex = `SSTF picks ${to}: closest to the head (distance ${dist}) among pending requests.`;
    else if (algorithm === 'FCFS') ex = `FCFS services requests strictly in arrival order: next is ${to} (distance ${dist}).`;
    else ex = `${algorithm} services ${to} on its sweep (distance ${dist}).`;
    if (isClookJump && !countReturn) total -= dist;
    rec.push({ time: i, state: { head: to, served: [...served], pending: [...pending], movement: total, path: path.slice(0, i + 1), jump: isJump || isClookJump }, decision: servicing ? `Service ${to}` : `Move to ${to}`, explanation: ex, active: [`c${to}`], line: servicing ? 3 : 4, vars: { head: to, distance: dist, total }, metrics: { total } });
  }
  return { algorithm, path, order, totalMovement: total, averageMovement: total / reqs.length, trace: rec.done() };
}

export function compareDisk(input: DiskInput): DiskResult[] {
  return DISK_ALGORITHMS.map((a) => runDisk(a.id, input));
}

export const TEXTBOOK_DISK: DiskInput = { requests: [98, 183, 37, 122, 14, 124, 65, 67], head: 53, cylinders: 200, direction: 'up' };
