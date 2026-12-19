import { TraceRecorder, type Trace } from '@/types/trace';

/** Five-state process model plus transitions used throughout KernelVerse. */
export type ProcessState = 'new' | 'ready' | 'running' | 'waiting' | 'terminated';
export type ProcessEvent = 'admit' | 'dispatch' | 'preempt' | 'io_request' | 'io_complete' | 'exit';

export const TRANSITIONS: Record<ProcessEvent, { from: ProcessState; to: ProcessState; label: string; why: string }> = {
  admit: { from: 'new', to: 'ready', label: 'Admitted', why: 'The OS has created the PCB and allocated memory; the process can now compete for the CPU.' },
  dispatch: { from: 'ready', to: 'running', label: 'Scheduler dispatch', why: 'The CPU scheduler selected this process; the dispatcher loads its context onto the CPU.' },
  preempt: { from: 'running', to: 'ready', label: 'Interrupt / preemption', why: 'A timer interrupt (quantum expired) or a higher-priority process forces the process off the CPU. It is still runnable.' },
  io_request: { from: 'running', to: 'waiting', label: 'I/O or event wait', why: 'The process asked for I/O or waits for an event. It cannot use the CPU until the event happens, so it leaves the CPU voluntarily.' },
  io_complete: { from: 'waiting', to: 'ready', label: 'I/O completion', why: 'The device raised an interrupt: the awaited I/O finished. The process becomes runnable again (it does NOT go straight to running).' },
  exit: { from: 'running', to: 'terminated', label: 'Exit', why: 'The process executed its last instruction or called exit(). The OS reclaims its resources.' },
};

export function canTransition(state: ProcessState, event: ProcessEvent): boolean {
  return TRANSITIONS[event].from === state;
}

export function transition(state: ProcessState, event: ProcessEvent): ProcessState {
  const t = TRANSITIONS[event];
  if (t.from !== state) throw new Error(`Invalid transition: cannot "${event}" a process in state "${state}" (requires "${t.from}").`);
  return t.to;
}

export function availableEvents(state: ProcessState): ProcessEvent[] {
  return (Object.keys(TRANSITIONS) as ProcessEvent[]).filter((e) => TRANSITIONS[e].from === state);
}

export interface Registers {
  PC: number;
  SP: number;
  AX: number;
  BX: number;
}

export interface PCB {
  pid: number;
  name: string;
  state: ProcessState;
  priority: number;
  registers: Registers;
  memoryBase: number;
  memoryLimit: number;
  cpuTime: number;
  openFiles: string[];
  parent: number | null;
}

export function createPCB(pid: number, name: string, rng: () => number, parent: number | null = null): PCB {
  const base = 0x1000 * (1 + Math.floor(rng() * 15));
  return {
    pid,
    name,
    state: 'new',
    priority: 1 + Math.floor(rng() * 5),
    registers: { PC: base + Math.floor(rng() * 0x80) * 4, SP: base + 0xff0, AX: Math.floor(rng() * 256), BX: Math.floor(rng() * 256) },
    memoryBase: base,
    memoryLimit: 0x1000,
    cpuTime: 0,
    openFiles: ['stdin', 'stdout', 'stderr'],
    parent,
  };
}

/** Execute n instructions: advances PC and mutates registers deterministically. */
export function executeInstructions(pcb: PCB, n: number): PCB {
  const r = { ...pcb.registers };
  for (let i = 0; i < n; i++) {
    r.PC += 4;
    r.AX = (r.AX * 3 + 7) % 256;
    r.BX = (r.BX + r.AX) % 256;
  }
  return { ...pcb, registers: r, cpuTime: pcb.cpuTime + n };
}

export interface ContextSwitchState {
  cpu: Registers | null;
  cpuOwner: number | null;
  pcbA: PCB;
  pcbB: PCB;
  phase: 'running-A' | 'interrupt' | 'save-A' | 'scheduler' | 'load-B' | 'running-B';
}

/** Produces a step-by-step trace of a context switch from process A to process B. */
export function contextSwitchTrace(a: PCB, b: PCB, instructions = 3): Trace<ContextSwitchState> {
  const rec = new TraceRecorder<ContextSwitchState>();
  let A: PCB = { ...a, state: 'running' };
  let B: PCB = { ...b, state: 'ready' };
  rec.push({ time: 0, state: { cpu: { ...A.registers }, cpuOwner: A.pid, pcbA: A, pcbB: B, phase: 'running-A' }, decision: `${A.name} running`, explanation: `${A.name} (PID ${A.pid}) owns the CPU. The CPU registers hold its live values.`, active: ['cpu', 'A'], line: 1 });
  A = executeInstructions(A, instructions);
  rec.push({ time: instructions, state: { cpu: { ...A.registers }, cpuOwner: A.pid, pcbA: { ...A, registers: a.registers }, pcbB: B, phase: 'running-A' }, decision: `Execute ${instructions} instructions`, explanation: `Each instruction advances the program counter by 4 bytes and updates AX/BX. The PCB in memory still holds the OLD values — the live values exist only in CPU registers.`, active: ['cpu'], line: 1, vars: { PC: `0x${A.registers.PC.toString(16)}`, AX: A.registers.AX, BX: A.registers.BX } });
  rec.push({ time: instructions, state: { cpu: { ...A.registers }, cpuOwner: A.pid, pcbA: { ...A, registers: a.registers }, pcbB: B, phase: 'interrupt' }, decision: 'Timer interrupt', explanation: 'The hardware timer fires. The CPU switches to kernel mode and jumps to the interrupt handler.', active: ['timer', 'cpu'], line: 2 });
  A = { ...A, state: 'ready' };
  rec.push({ time: instructions + 1, state: { cpu: { ...A.registers }, cpuOwner: null, pcbA: A, pcbB: B, phase: 'save-A' }, decision: `Save ${A.name} context`, explanation: `The kernel copies PC, SP, AX and BX from the CPU into ${A.name}'s PCB and marks it Ready. Without this step ${A.name} could never resume where it stopped.`, active: ['cpu', 'A'], line: 3, vars: { 'PCB_A.PC': `0x${A.registers.PC.toString(16)}`, 'PCB_A.state': 'ready' } });
  rec.push({ time: instructions + 2, state: { cpu: { ...A.registers }, cpuOwner: null, pcbA: A, pcbB: B, phase: 'scheduler' }, decision: `Scheduler picks ${B.name}`, explanation: `The CPU scheduler chooses ${B.name} from the ready queue.`, active: ['scheduler'], line: 4 });
  B = { ...B, state: 'running' };
  rec.push({ time: instructions + 3, state: { cpu: { ...B.registers }, cpuOwner: B.pid, pcbA: A, pcbB: B, phase: 'load-B' }, decision: `Restore ${B.name} context`, explanation: `The kernel loads ${B.name}'s saved registers from its PCB into the CPU, switches back to user mode and jumps to its saved PC.`, active: ['cpu', 'B'], line: 5, vars: { PC: `0x${B.registers.PC.toString(16)}`, AX: B.registers.AX, BX: B.registers.BX } });
  const B2 = executeInstructions(B, instructions);
  rec.push({ time: instructions * 2 + 3, state: { cpu: { ...B2.registers }, cpuOwner: B.pid, pcbA: A, pcbB: B, phase: 'running-B' }, decision: `${B.name} running`, explanation: `${B.name} continues exactly where it left off. The time spent saving and loading (no useful work) is the context-switch overhead.`, active: ['cpu', 'B'], line: 6 });
  return rec.done();
}

export const CONTEXT_SWITCH_PSEUDOCODE = [
  'running process executes user instructions',
  'timer interrupt → trap into kernel mode',
  'save CPU registers (PC, SP, AX, BX) → PCB[current]; state ← READY',
  'next ← scheduler.pick(ready_queue)',
  'load PCB[next] registers → CPU; state ← RUNNING',
  'return to user mode at PCB[next].PC',
];

/* ───────── Process tree: fork, exit, wait, zombies and orphans ───────── */
export interface TreeProc {
  pid: number;
  ppid: number | null;
  name: string;
  status: 'running' | 'zombie';
  exitCode: number | null;
}

export interface ProcTree {
  procs: TreeProc[];
  nextPid: number;
  log: string[];
}

export function createTree(): ProcTree {
  return { procs: [{ pid: 1, ppid: null, name: 'init', status: 'running', exitCode: null }, { pid: 100, ppid: 1, name: 'shell', status: 'running', exitCode: null }], nextPid: 101, log: ['init (PID 1) started the shell (PID 100).'] };
}

const cloneTree = (t: ProcTree): ProcTree => ({ procs: t.procs.map((p) => ({ ...p })), nextPid: t.nextPid, log: [...t.log] });

export function treeFork(t0: ProcTree, pid: number): ProcTree {
  const p = t0.procs.find((x) => x.pid === pid);
  if (!p || p.status !== 'running') throw new Error(`PID ${pid} cannot fork (not running).`);
  if (t0.procs.length >= 24) throw new Error('Process table full (limit 24 in this lab).');
  const t = cloneTree(t0);
  const child = t.nextPid++;
  t.procs.push({ pid: child, ppid: pid, name: `${p.name}-child`, status: 'running', exitCode: null });
  t.log.push(`PID ${pid} called fork(): child PID ${child} created (fork returned ${child} to the parent and 0 to the child).`);
  return t;
}

/** A process exits. It becomes a zombie unless its parent is init, which reaps immediately. Its children are re-parented to init. */
export function treeExit(t0: ProcTree, pid: number, code = 0): ProcTree {
  if (pid === 1) throw new Error('init (PID 1) cannot exit.');
  const p = t0.procs.find((x) => x.pid === pid);
  if (!p || p.status !== 'running') throw new Error(`PID ${pid} is not running.`);
  let t = cloneTree(t0);
  const me = t.procs.find((x) => x.pid === pid)!;
  me.status = 'zombie';
  me.exitCode = code;
  t.log.push(`PID ${pid} called exit(${code}). Its resources are freed but its PCB stays as a ZOMBIE holding the exit status.`);
  const kids = t.procs.filter((x) => x.ppid === pid);
  for (const k of kids) k.ppid = 1;
  if (kids.length) t.log.push(`Children ${kids.map((k) => k.pid).join(', ')} became ORPHANS and were re-parented to init (PID 1).`);
  // init reaps zombie children automatically
  t = reapInit(t);
  return t;
}

function reapInit(t: ProcTree): ProcTree {
  const z = t.procs.filter((x) => x.ppid === 1 && x.status === 'zombie');
  if (z.length) {
    t.procs = t.procs.filter((x) => !z.includes(x));
    t.log.push(`init reaped zombie(s) ${z.map((x) => x.pid).join(', ')} with wait().`);
  }
  return t;
}

/** Parent calls wait(): reaps one zombie child if any. */
export function treeWait(t0: ProcTree, pid: number): ProcTree {
  const t = cloneTree(t0);
  const z = t.procs.find((x) => x.ppid === pid && x.status === 'zombie');
  if (!z) {
    const hasKids = t.procs.some((x) => x.ppid === pid);
    t.log.push(hasKids ? `PID ${pid} called wait(): no child has exited yet, so the parent would BLOCK until one does.` : `PID ${pid} called wait(): it has no children — wait() returns -1 (ECHILD).`);
    return t;
  }
  t.procs = t.procs.filter((x) => x !== z);
  t.log.push(`PID ${pid} called wait(): reaped zombie child ${z.pid} (exit status ${z.exitCode}). Its PCB is finally removed.`);
  return t;
}

export const forkCount = (forks: number): number => 2 ** forks;
