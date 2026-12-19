import gsap from 'gsap';
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '@/stores/settings';

interface Node { id: string; label: string; x: number; y: number; w: number; h: number; purpose: string; example: string; tone: 'accent' | 'violet' | 'ok' | 'warn' }

const NODES: Node[] = [
  { id: 'apps', label: 'User Applications', x: 30, y: 14, w: 580, h: 42, tone: 'accent', purpose: 'Programs you run — editors, browsers, games. They run in user mode with no direct hardware access.', example: 'A text editor wants to open notes.txt.' },
  { id: 'syscall', label: 'System Call Interface', x: 130, y: 80, w: 380, h: 34, tone: 'violet', purpose: 'The only door from user mode into the kernel. A trap instruction switches the CPU into kernel mode.', example: 'open("notes.txt") becomes syscall #2 on x86-64 Linux.' },
  { id: 'proc', label: 'Process Manager', x: 30, y: 142, w: 135, h: 40, tone: 'ok', purpose: 'Creates and terminates processes, maintains PCBs and process states.', example: 'fork() creates a child process for a new browser tab.' },
  { id: 'sched', label: 'CPU Scheduler', x: 178, y: 142, w: 135, h: 40, tone: 'ok', purpose: 'Chooses which ready process runs next on each CPU core.', example: 'Gives the music player a time slice so audio never stutters.' },
  { id: 'mem', label: 'Memory Manager', x: 326, y: 142, w: 135, h: 40, tone: 'ok', purpose: 'Allocates memory, maintains page tables, handles page faults.', example: 'Loads a page of a large photo only when you scroll to it.' },
  { id: 'fs', label: 'File System', x: 474, y: 142, w: 135, h: 40, tone: 'ok', purpose: 'Maps file names to disk blocks, enforces permissions.', example: 'Finds which blocks hold notes.txt via its inode.' },
  { id: 'kernel', label: 'Operating System Kernel', x: 30, y: 208, w: 580, h: 36, tone: 'violet', purpose: 'The privileged core coordinating every subsystem, handling interrupts and system calls.', example: 'Routes the open() request to the file system code.' },
  { id: 'drivers', label: 'Device Drivers', x: 130, y: 270, w: 380, h: 34, tone: 'warn', purpose: 'Kernel modules that speak each device controller’s language.', example: 'The NVMe driver issues a read command to the SSD controller.' },
  { id: 'hw', label: 'Physical Hardware · CPU · RAM · Storage · Devices', x: 30, y: 330, w: 580, h: 44, tone: 'accent', purpose: 'The real machine. Only kernel-mode code may program it directly.', example: 'The storage device returns the requested blocks via DMA.' },
];

const FLOWS: Record<string, { label: string; path: string[]; steps: string[] }> = {
  open: { label: 'Open File', path: ['apps', 'syscall', 'kernel', 'fs', 'kernel', 'drivers', 'hw', 'drivers', 'kernel', 'syscall', 'apps'], steps: ['App calls open("notes.txt")', 'Trap into kernel mode', 'Kernel dispatches the system call', 'File system resolves the path to an inode', 'Kernel asks the block layer for the data', 'Driver programs the disk controller', 'Device reads the blocks (DMA)', 'Completion interrupt reaches the driver', 'Kernel creates an open-file entry', 'Return to user mode with a file descriptor', 'App receives fd = 3'] },
  alloc: { label: 'Allocate Memory', path: ['apps', 'syscall', 'kernel', 'mem', 'hw', 'mem', 'kernel', 'syscall', 'apps'], steps: ['App calls malloc → mmap()', 'Trap into kernel mode', 'Kernel dispatches mmap', 'Memory manager reserves a virtual range', 'Frames are mapped lazily on first touch', 'Page table entries updated', 'Kernel returns', 'Back to user mode', 'App receives a pointer'] },
  run: { label: 'Run Program', path: ['apps', 'syscall', 'kernel', 'proc', 'mem', 'sched', 'hw'], steps: ['Shell calls fork() + exec()', 'Trap into kernel mode', 'Kernel dispatches the call', 'Process manager creates a PCB', 'Memory manager builds the address space', 'Scheduler adds the process to the ready queue', 'Dispatcher loads it onto a CPU core'] },
  key: { label: 'Key Press', path: ['hw', 'drivers', 'kernel', 'sched', 'apps'], steps: ['Keyboard controller raises an interrupt', 'Driver’s handler reads the scancode', 'Kernel queues the input event', 'Waiting app becomes ready; scheduler runs it', 'App receives the character'] },
};

const center = (id: string) => {
  const n = NODES.find((x) => x.id === id)!;
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
};
const TONE = { accent: 'var(--kv-accent)', violet: 'var(--kv-accent2)', ok: 'var(--kv-ok)', warn: 'var(--kv-warn)' };

export function ArchitectureHero() {
  const [selected, setSelected] = useState<Node | null>(null);
  const [flow, setFlow] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [stepText, setStepText] = useState('');
  const packet = useRef<SVGCircleElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => () => { tl.current?.kill(); }, []);

  const play = (key: string) => {
    tl.current?.kill();
    const f = FLOWS[key];
    setFlow(key);
    setSelected(null);
    const el = packet.current;
    if (!el) return;
    const start = center(f.path[0]);
    gsap.set(el, { attr: { cx: start.x, cy: start.y }, opacity: 1 });
    const reduce = prefersReducedMotion();
    const t = gsap.timeline({ onComplete: () => { setActive(null); gsap.to(el, { opacity: 0, duration: 0.3 }); } });
    f.path.forEach((id, i) => {
      const c = center(id);
      t.to(el, { attr: { cx: c.x, cy: c.y }, duration: reduce ? 0.01 : i === 0 ? 0.01 : 0.55, ease: 'power2.inOut', onStart: () => { setActive(id); setStepText(`${i + 1}. ${f.steps[i]}`); } });
      t.to({}, { duration: reduce ? 0.6 : 0.45 });
    });
    tl.current = t;
  };

  const lines: [string, string][] = [['apps', 'syscall'], ['syscall', 'kernel'], ['proc', 'kernel'], ['sched', 'kernel'], ['mem', 'kernel'], ['fs', 'kernel'], ['kernel', 'drivers'], ['drivers', 'hw']];

  return (
    <div className="grid gap-4 items-start @min-[840px]:grid-cols-[minmax(0,1fr)_260px]">
      <div className="rounded-2xl border border-line bg-bg2/60 p-2">
        <svg viewBox="0 0 640 388" className="h-auto w-full" role="img" aria-label="Interactive operating system architecture diagram">
          <line x1="16" x2="624" y1="128" y2="128" stroke="var(--kv-faint)" strokeDasharray="4 4" />
          <text x="20" y="124" fontSize="9" fill="var(--kv-faint)" fontFamily="JetBrains Mono Variable">USER MODE ↑</text>
          <text x="20" y="140" fontSize="9" fill="var(--kv-faint)" fontFamily="JetBrains Mono Variable">KERNEL MODE ↓</text>
          {lines.map(([a, b]) => {
            const p = center(a); const q = center(b);
            return <line key={a + b} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="var(--kv-border)" strokeWidth="2" className={flow ? 'flow-line' : ''} />;
          })}
          {NODES.map((n) => {
            const on = active === n.id || selected?.id === n.id;
            return (
              <g key={n.id} role="button" tabIndex={0} aria-label={`${n.label}: show details`} onClick={() => setSelected(n)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(n)} className="cursor-pointer outline-none">
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx="10" fill="var(--kv-card)" stroke={on ? TONE[n.tone] : 'var(--kv-border)'} strokeWidth={on ? 2.5 : 1.2} style={{ filter: on ? `drop-shadow(0 0 8px ${TONE[n.tone]})` : undefined, transition: 'stroke .2s' }} />
                <text x={n.x + n.w / 2} y={n.y + n.h / 2 + 4} textAnchor="middle" fontSize={n.w < 200 ? 11 : 13} fontWeight={600} fill={on ? TONE[n.tone] : 'var(--kv-text)'} fontFamily="Space Grotesk Variable">{n.label}</text>
              </g>
            );
          })}
          <circle ref={packet} r="7" cx="-20" cy="-20" fill="var(--kv-accent)" opacity="0" style={{ filter: 'drop-shadow(0 0 6px var(--kv-accent))' }} />
        </svg>
      </div>
      <div className="grid gap-3 @min-[510px]:grid-cols-2 @min-[840px]:grid-cols-1">
        <div>
          <div className="kicker mb-2">Animate a request</div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(FLOWS).map(([k, f]) => (
              <button key={k} className={`btn-ghost justify-start py-1.5 text-xs ${flow === k ? 'border-accent text-accent' : ''}`} onClick={() => play(k)}>{f.label}</button>
            ))}
          </div>
        </div>
        <div className="rounded-2xl border border-line bg-card p-3 text-sm" aria-live="polite">
          {selected ? (
            <>
              <div className="font-semibold" style={{ color: TONE[selected.tone] }}>{selected.label}</div>
              <p className="mt-1 leading-relaxed">{selected.purpose}</p>
              <p className="mt-2 text-muted"><b className="text-fg">Example:</b> {selected.example}</p>
            </>
          ) : flow ? (
            <>
              <div className="font-semibold text-accent">{FLOWS[flow].label}</div>
              <p className="mt-1 font-mono text-xs leading-relaxed">{stepText}</p>
              <ol className="mt-2 space-y-0.5 text-xs text-muted">{FLOWS[flow].steps.map((s, i) => <li key={i} className={stepText.startsWith(`${i + 1}.`) ? 'text-fg' : ''}>{i + 1}. {s}</li>)}</ol>
            </>
          ) : (
            <p className="text-muted">Click any component to learn its purpose, or animate a request to watch it travel through the system.</p>
          )}
        </div>
      </div>
    </div>
  );
}
