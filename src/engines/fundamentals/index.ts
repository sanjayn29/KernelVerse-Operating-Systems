import { TraceRecorder, type Trace } from '@/types/trace';

/* ───────── Boot process ───────── */
export interface BootState { stage: number; log: string[]; mode: 'real' | 'protected' | 'user'; }
export const BOOT_STAGES = [
  { id: 'power', label: 'Power On', detail: 'The power supply stabilises and signals “power good”. The CPU resets and starts executing at a fixed address that maps to firmware ROM.', log: '[    0.000] CPU reset vector → firmware' },
  { id: 'firmware', label: 'Firmware (BIOS/UEFI)', detail: 'Firmware runs the Power-On Self-Test (POST), initialises RAM and devices, then locates a bootable device using the configured boot order.', log: '[    0.120] POST ok · 16384 MB RAM · boot device: nvme0' },
  { id: 'bootloader', label: 'Bootloader', detail: 'The bootloader (e.g. GRUB or Windows Boot Manager) is loaded from disk, offers boot choices, then loads the kernel image and initial RAM disk into memory.', log: '[    0.900] GRUB: loading vmlinuz + initrd' },
  { id: 'kernel', label: 'Kernel', detail: 'The kernel switches the CPU to protected/long mode, sets up page tables and interrupt vectors, initialises the scheduler, memory manager and drivers, and mounts the root file system.', log: '[    1.400] Linux: paging on · IDT loaded · root mounted' },
  { id: 'services', label: 'System Services', detail: 'The kernel starts the first user process, PID 1 (init/systemd), which launches background services: networking, logging, login managers.', log: '[    2.300] systemd[1]: started network, journald, sshd' },
  { id: 'ui', label: 'User Interface', detail: 'A login screen or shell appears. From now on, user programs run in user mode and request services through system calls.', log: '[    3.100] login: ready' },
];
export function bootTrace(): Trace<BootState> {
  const rec = new TraceRecorder<BootState>();
  BOOT_STAGES.forEach((s, i) => rec.push({ time: i, state: { stage: i, log: BOOT_STAGES.slice(0, i + 1).map((x) => x.log), mode: i < 3 ? 'real' : i === 3 ? 'protected' : 'user' }, decision: s.label, explanation: s.detail, active: [s.id], line: i + 1 }));
  return rec.done();
}

/* ───────── System calls ───────── */
export type SyscallName = 'read' | 'write' | 'open' | 'fork' | 'getpid';
export const SYSCALLS: Record<SyscallName, { num: number; sig: string; handler: string; work: string[]; ret: (arg: string) => string }> = {
  open: { num: 2, sig: 'open(path, flags)', handler: 'sys_open', work: ['Resolve the path through the directory tree', 'Check permissions in the inode', 'Allocate a file descriptor in the process table'], ret: () => '3 (file descriptor)' },
  read: { num: 0, sig: 'read(fd, buf, n)', handler: 'sys_read', work: ['Validate the fd and user buffer address', 'Fetch data from the page cache (or start disk I/O and block)', 'Copy bytes into the user buffer'], ret: (a) => `${Math.min(Number(a) || 64, 4096)} (bytes read)` },
  write: { num: 1, sig: 'write(fd, buf, n)', handler: 'sys_write', work: ['Validate the fd and user buffer', 'Copy bytes from user space into a kernel buffer', 'Queue the data for the device or file'], ret: (a) => `${Math.min(Number(a) || 64, 4096)} (bytes written)` },
  fork: { num: 57, sig: 'fork()', handler: 'sys_fork', work: ['Allocate a new PCB and PID', 'Duplicate the address space (copy-on-write)', 'Add the child to the ready queue'], ret: () => 'child PID in parent, 0 in child' },
  getpid: { num: 39, sig: 'getpid()', handler: 'sys_getpid', work: ['Read the PID field from the current PCB'], ret: () => '4242' },
};
export interface SyscallState { mode: 'user' | 'kernel'; location: 'app' | 'libc' | 'trap' | 'table' | 'handler' | 'return'; registers: Record<string, string>; }
export function syscallTrace(name: SyscallName, arg = '64'): Trace<SyscallState> {
  const sc = SYSCALLS[name];
  const rec = new TraceRecorder<SyscallState>();
  const regs: Record<string, string> = { RAX: '—', RDI: '—', RSI: '—', RDX: '—' };
  rec.push({ time: 0, state: { mode: 'user', location: 'app', registers: { ...regs } }, decision: `App calls ${sc.sig}`, explanation: 'The program calls an ordinary C library function. Nothing privileged has happened yet.', active: ['app'], line: 1 });
  regs.RAX = String(sc.num); regs.RDI = name === 'open' ? '"notes.txt"' : name === 'fork' || name === 'getpid' ? '—' : '3'; regs.RDX = name === 'read' || name === 'write' ? arg : '—';
  rec.push({ time: 1, state: { mode: 'user', location: 'libc', registers: { ...regs } }, decision: 'Library loads registers', explanation: `The libc wrapper puts the system-call number (${sc.num}) in RAX and the arguments in RDI/RSI/RDX.`, active: ['libc'], line: 2, vars: { RAX: sc.num } });
  rec.push({ time: 2, state: { mode: 'kernel', location: 'trap', registers: { ...regs } }, decision: 'Trap → kernel mode', explanation: 'The `syscall` instruction switches the mode bit to kernel mode, saves the user PC and jumps to the kernel’s single entry point. User code cannot choose where it lands.', active: ['trap', 'mode'], line: 3, vars: { mode: 'kernel' } });
  rec.push({ time: 3, state: { mode: 'kernel', location: 'table', registers: { ...regs } }, decision: `Dispatch table[${sc.num}] → ${sc.handler}`, explanation: 'The kernel validates the number and uses it as an index into the system-call table to find the handler.', active: ['table'], line: 4 });
  sc.work.forEach((w, i) => rec.push({ time: 4 + i, state: { mode: 'kernel', location: 'handler', registers: { ...regs } }, decision: `${sc.handler}: step ${i + 1}`, explanation: `${w}. Arguments from user space are never trusted — the kernel checks them first.`, active: ['handler'], line: 5 }));
  regs.RAX = sc.ret(arg);
  rec.push({ time: 4 + sc.work.length, state: { mode: 'kernel', location: 'return', registers: { ...regs } }, decision: 'Return value in RAX', explanation: `The handler stores the result (${regs.RAX}) in RAX. On error it would store a negative errno.`, active: ['handler'], line: 6, vars: { RAX: regs.RAX } });
  rec.push({ time: 5 + sc.work.length, state: { mode: 'user', location: 'app', registers: { ...regs } }, decision: 'sysret → user mode', explanation: 'The CPU switches back to user mode and resumes the program right after the system call, which now sees the return value.', active: ['app', 'mode'], line: 7, vars: { mode: 'user' } });
  return rec.done();
}
export const SYSCALL_PSEUDOCODE = ['app: result = read(fd, buf, n)', 'libc: RAX ← syscall number; RDI.. ← args', 'syscall instruction: mode ← KERNEL; jump to entry', 'handler ← syscall_table[RAX]', 'handler validates args and does the work', 'RAX ← return value (or −errno)', 'sysret: mode ← USER; resume after the call'];

/* ───────── Interrupts ───────── */
export type IrqKind = 'timer' | 'keyboard' | 'disk';
export const IRQS: Record<IrqKind, { vector: number; handler: string[]; label: string }> = {
  timer: { vector: 32, label: 'Timer', handler: ['Acknowledge the timer', 'Update system time and the running process’s CPU usage', 'Check whether the time slice expired (scheduler may preempt)'] },
  keyboard: { vector: 33, label: 'Keyboard', handler: ['Read the scancode from the keyboard controller port', 'Translate it and put the character into the input buffer', 'Wake the process waiting for input'] },
  disk: { vector: 46, label: 'Disk', handler: ['Read the controller status (DMA finished)', 'Mark the I/O request complete', 'Move the waiting process to the ready queue'] },
};
export interface IrqState { pc: number; executed: number[]; inHandler: boolean; stack: string[]; phase: 'running' | 'pending' | 'save' | 'vector' | 'handler' | 'restore' | 'resumed'; handlerStep: number; }
export function interruptTrace(kind: IrqKind, at: number, total = 6): Trace<IrqState> {
  if (!Number.isInteger(at) || at < 1 || at >= total) throw new Error(`Interrupt position must be between 1 and ${total - 1}.`);
  const irq = IRQS[kind];
  const rec = new TraceRecorder<IrqState>();
  const executed: number[] = [];
  const base = 0x400;
  const s = (p: Partial<IrqState>): IrqState => ({ pc: base, executed: [...executed], inHandler: false, stack: [], phase: 'running', handlerStep: -1, ...p });
  for (let i = 0; i < at; i++) { executed.push(i); rec.push({ time: rec.length, state: s({ pc: base + (i + 1) * 4 }), decision: `Execute instruction ${i + 1}`, explanation: `The CPU executes the user program instruction at 0x${(base + i * 4).toString(16)} and advances the PC.`, active: ['cpu'] }); }
  const pc = base + at * 4;
  rec.push({ time: rec.length, state: s({ pc, phase: 'pending' }), decision: `${irq.label} interrupt raised (IRQ → vector ${irq.vector})`, explanation: 'The device asserts its interrupt line. The CPU finishes the current instruction first — interrupts are only taken between instructions.', active: ['device'] });
  rec.push({ time: rec.length, state: s({ pc, phase: 'save', stack: [`PC=0x${pc.toString(16)}`, 'FLAGS', 'mode=user'] }), decision: 'Save state', explanation: 'The hardware pushes the PC and flags so the program can resume exactly here; the CPU switches to kernel mode.', active: ['stack'] });
  rec.push({ time: rec.length, state: s({ pc: 0xffff0000 + irq.vector * 16, phase: 'vector', inHandler: true, stack: [`PC=0x${pc.toString(16)}`, 'FLAGS', 'mode=user'] }), decision: `Look up vector ${irq.vector}`, explanation: 'The CPU indexes the interrupt vector (descriptor) table with the vector number and jumps to the handler address stored there.', active: ['ivt'] });
  irq.handler.forEach((h, i) => rec.push({ time: rec.length, state: s({ pc: 0xffff0000 + irq.vector * 16 + (i + 1) * 4, phase: 'handler', inHandler: true, handlerStep: i, stack: [`PC=0x${pc.toString(16)}`, 'FLAGS', 'mode=user'] }), decision: `Handler: ${h}`, explanation: `${h}. Handlers are short; longer work is deferred to run later.`, active: ['handler'] }));
  rec.push({ time: rec.length, state: s({ pc, phase: 'restore' }), decision: 'Return from interrupt (iret)', explanation: 'The saved PC and flags are popped and the CPU returns to user mode.', active: ['stack'] });
  for (let i = at; i < total; i++) { executed.push(i); rec.push({ time: rec.length, state: s({ pc: base + (i + 1) * 4, phase: 'resumed' }), decision: `Resume: instruction ${i + 1}`, explanation: i === at ? 'The program continues as if nothing happened — it never notices the interrupt (except for the time lost).' : 'Normal execution continues.', active: ['cpu'] }); }
  return rec.done();
}
