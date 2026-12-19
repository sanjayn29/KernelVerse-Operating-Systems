import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Card, ErrorList, NumberField, Segmented, Select } from '@/components/common/ui';
import { StepFlow } from '@/components/visualizations/StepFlow';
import { KernelArchFlow, type KernelKind } from '@/components/visualizations/KernelArchFlow';
import { BOOT_STAGES, IRQS, SYSCALLS, SYSCALL_PSEUDOCODE, bootTrace, interruptTrace, syscallTrace, type BootState, type IrqKind, type IrqState, type SyscallName, type SyscallState } from '@/engines/fundamentals';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import type { TraceStep } from '@/types/trace';

function BootView({ s }: { s: TraceStep<BootState> }) {
  return (
    <div className="space-y-4">
      <StepFlow stages={BOOT_STAGES} active={s.state.stage} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-card p-3 text-sm">
          <div className="kicker mb-1">CPU mode</div>
          <div className="font-mono text-lg text-accent">{s.state.mode === 'real' ? 'firmware / real mode' : s.state.mode === 'protected' ? 'kernel · protected mode, paging on' : 'user mode available'}</div>
        </div>
        <pre className="h-36 overflow-auto rounded-xl border border-line bg-[#05080f] p-3 font-mono text-[11px] leading-5 text-[#9be7c4]">{s.state.log.join('\n')}</pre>
      </div>
    </div>
  );
}


function SyscallView({ s, name }: { s: TraceStep<SyscallState>; name: SyscallName }) {
  const userY = 30, kernY = 150;
  const xs: Record<SyscallState['location'], number> = { app: 60, libc: 190, trap: 320, table: 450, handler: 580, return: 580 };
  const loc = s.state.location;
  const y = loc === 'app' || loc === 'libc' ? userY : kernY;
  return (
    <div className="space-y-3">
      <svg viewBox="0 0 680 210" className="h-auto w-full" role="img" aria-label="System call path between user mode and kernel mode">
        <rect x="0" y="0" width="680" height="95" fill="var(--kv-accent)" opacity="0.05" />
        <rect x="0" y="105" width="680" height="105" fill="var(--kv-accent2)" opacity="0.07" />
        <text x="8" y="16" fontSize="10" fill="var(--kv-muted)" fontFamily="JetBrains Mono Variable">USER MODE (ring 3)</text>
        <text x="8" y="122" fontSize="10" fill="var(--kv-muted)" fontFamily="JetBrains Mono Variable">KERNEL MODE (ring 0)</text>
        <line x1="0" x2="680" y1="100" y2="100" stroke="var(--kv-faint)" strokeDasharray="5 4" />
        {[['app', 'App', userY], ['libc', 'libc wrapper', userY], ['trap', 'syscall entry', kernY], ['table', 'syscall table', kernY], ['handler', SYSCALLS[name].handler, kernY]].map(([id, label, yy]) => (
          <g key={id as string}>
            <rect x={xs[id as SyscallState['location']] - 55} y={(yy as number) - 2} width="110" height="40" rx="9" fill="var(--kv-card)" stroke={loc === id || (id === 'handler' && loc === 'return') ? 'var(--kv-accent)' : 'var(--kv-border)'} strokeWidth="2" />
            <text x={xs[id as SyscallState['location']]} y={(yy as number) + 22} textAnchor="middle" fontSize="12" fill="var(--kv-text)" fontFamily="JetBrains Mono Variable">{label as string}</text>
          </g>
        ))}
        <motion.circle r="8" fill="var(--kv-accent)" animate={{ cx: xs[loc], cy: y + 18 }} transition={{ type: 'spring', stiffness: 120, damping: 16 }} style={{ filter: 'drop-shadow(0 0 6px var(--kv-accent))' }} />
      </svg>
      <div className="flex flex-wrap gap-2 font-mono text-xs">
        <span className={`rounded-md border px-2 py-1 ${s.state.mode === 'kernel' ? 'border-accent2 text-accent2' : 'border-accent text-accent'}`}>mode bit = {s.state.mode === 'kernel' ? '0 (kernel)' : '1 (user)'}</span>
        {Object.entries(s.state.registers).map(([k, v]) => <span key={k} className="rounded-md border border-line px-2 py-1">{k}={v}</span>)}
      </div>
    </div>
  );
}


function IrqView({ s, kind }: { s: TraceStep<IrqState>; kind: IrqKind }) {
  const irq = IRQS[kind];
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <div className="rounded-xl border border-line bg-card p-3">
        <div className="kicker mb-2">User program</div>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`flex justify-between rounded px-2 py-0.5 font-mono text-xs ${s.state.executed.includes(i) ? 'text-ok' : 'text-muted'} ${s.state.executed[s.state.executed.length - 1] === i && !s.state.inHandler ? 'bg-accent/10' : ''}`}>
            <span>0x{(0x400 + i * 4).toString(16)}</span><span>instr {i + 1}</span><span>{s.state.executed.includes(i) ? '✓' : ''}</span>
          </div>
        ))}
      </div>
      <div className={`rounded-xl border p-3 ${s.state.inHandler ? 'border-accent2 shadow-glow' : 'border-line'} bg-card`}>
        <div className="kicker mb-2">ISR · vector {irq.vector}</div>
        {irq.handler.map((h, i) => <div key={h} className={`rounded px-2 py-1 text-xs ${s.state.handlerStep === i ? 'bg-accent2/15 text-accent2' : s.state.handlerStep > i ? 'text-ok' : 'text-muted'}`}>{i + 1}. {h}</div>)}
      </div>
      <div className="rounded-xl border border-line bg-card p-3">
        <div className="kicker mb-2">CPU</div>
        <div className="font-mono text-sm">PC = <span className="text-accent">0x{s.state.pc.toString(16)}</span></div>
        <div className="font-mono text-sm">phase = {s.state.phase}</div>
        <div className="kicker mb-1 mt-3">Kernel stack</div>
        {s.state.stack.length ? s.state.stack.map((x) => <div key={x} className="rounded border border-line px-2 py-0.5 font-mono text-xs">{x}</div>) : <div className="text-xs text-faint">empty</div>}
      </div>
    </div>
  );
}

function Watch() {
  const { complete } = useModuleCtx();
  const steps = useMemo(() => bootTrace(), []);
  return <ConceptTheater id="boot" title="Booting process" subtitle="Power On → Firmware → Bootloader → Kernel → System Services → User Interface" steps={steps} onComplete={() => complete('watch')} render={(s) => <BootView s={s} />} baseMs={1800} />;
}

function Experiment() {
  const { experiment } = useModuleCtx();
  const [sc, setSc] = useState<SyscallName>('read');
  const [arg, setArg] = useState(128);
  const [scKey, setScKey] = useState(0);
  const [irq, setIrq] = useState<IrqKind>('keyboard');
  const [at, setAt] = useState(3);
  const [irqKey, setIrqKey] = useState(0);
  const irqTrace = useSafe(() => interruptTrace(irq, at), [irq, at]);
  const scTrace = useMemo(() => syscallTrace(sc, String(arg || 64)), [sc, arg]);
  return (
    <div className="space-y-5">
      <Card kicker="Simulator" title="System call: user mode → kernel mode → user mode">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="System call" value={sc} onChange={setSc} options={(Object.keys(SYSCALLS) as SyscallName[]).map((k) => ({ value: k, label: SYSCALLS[k].sig }))} />
          {(sc === 'read' || sc === 'write') && <NumberField label="Bytes (n)" value={arg} min={1} max={4096} onChange={setArg} className="w-32" />}
          <button className="btn-primary" onClick={() => { setScKey((k) => k + 1); experiment('syscall'); }}>Issue system call</button>
        </div>
      </Card>
      {scKey > 0 && <ConceptTheater key={`sc${scKey}`} id="syscall" title={`System call: ${SYSCALLS[sc].sig}`} steps={scTrace} autoPlay render={(s) => <SyscallView s={s} name={sc} />} />}
      <Card kicker="Simulator" title="Interrupt: pause, handle, resume">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Interrupt source" value={irq} onChange={setIrq} options={(Object.keys(IRQS) as IrqKind[]).map((k) => ({ value: k, label: `${IRQS[k].label} (vector ${IRQS[k].vector})` }))} />
          <NumberField label="Arrives after instruction #" value={at} min={1} max={5} onChange={setAt} className="w-48" />
          <button className="btn-primary" disabled={!irqTrace.value} onClick={() => { setIrqKey((k) => k + 1); experiment('interrupt'); }}>Raise interrupt</button>
        </div>
        <div className="mt-3"><ErrorList errors={irqTrace.error} /></div>
      </Card>
      {irqKey > 0 && irqTrace.value && <ConceptTheater key={`irq${irqKey}`} id="interrupt" title={`${IRQS[irq].label} interrupt`} steps={irqTrace.value} autoPlay render={(s) => <IrqView s={s} kind={irq} />} />}
    </div>
  );
}

function Code() {
  const { complete } = useModuleCtx();
  const [sc, setSc] = useState<SyscallName>('open');
  const steps = useMemo(() => syscallTrace(sc), [sc]);
  return (
    <div className="space-y-3">
      <Segmented label="System call" value={sc} onChange={setSc} options={(Object.keys(SYSCALLS) as SyscallName[]).map((k) => ({ value: k, label: k }))} />
      <ExecutionStudio key={sc} title={`Tracing ${SYSCALLS[sc].sig}`} steps={steps} pseudocode={SYSCALL_PSEUDOCODE} c={CODE.fundamentals.c} python={CODE.fundamentals.python} onComplete={() => complete('code')} center={(s) => <SyscallView s={s} name={sc} />} />
    </div>
  );
}

function Analyze() {
  const [kind, setKind] = useState<KernelKind>('monolithic');
  return (
    <div className="space-y-5">
      <Card kicker="React Flow" title="Kernel architecture comparison" actions={<Segmented label="Kernel type" value={kind} onChange={setKind} options={[{ value: 'monolithic', label: 'Monolithic' }, { value: 'microkernel', label: 'Microkernel' }, { value: 'hybrid', label: 'Hybrid' }]} />}>
        <KernelArchFlow kind={kind} />
      </Card>
      <Card kicker="Trade-offs" title="Side-by-side">
        <div className="overflow-x-auto">
          <table className="table-kv text-sm">
            <thead><tr><th>Property</th><th>Monolithic</th><th>Microkernel</th><th>Hybrid</th></tr></thead>
            <tbody>
              <tr><td>Services in kernel mode</td><td>All (FS, drivers, net)</td><td>Minimal: IPC, scheduling, basic MM</td><td>Most; some in user mode</td></tr>
              <tr><td>Communication</td><td>Function calls</td><td>Message passing (IPC)</td><td>Mostly calls, some messages</td></tr>
              <tr><td>Performance</td><td>Fastest path</td><td>IPC overhead per hop</td><td>Close to monolithic</td></tr>
              <tr><td>Fault isolation</td><td>A driver bug can crash the system</td><td>Faulty servers can be restarted</td><td>Partial</td></tr>
              <tr><td>Examples</td><td>Linux, traditional UNIX</td><td>MINIX 3, QNX, seL4</td><td>Windows NT, macOS XNU</td></tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-faint">“Mode switches / message hops” counts the transitions in this simplified read-a-file path; it illustrates structure and is not a benchmark.</p>
      </Card>
    </div>
  );
}

export default function FundamentalsPage() {
  return <ModuleLayout module="fundamentals" watch={<Watch />} experiment={<Experiment />} code={<Code />} analyze={<Analyze />} />;
}
