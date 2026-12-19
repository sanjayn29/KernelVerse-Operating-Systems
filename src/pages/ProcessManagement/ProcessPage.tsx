import { motion } from 'framer-motion';
import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Callout, Card, KV, NumberField } from '@/components/common/ui';
import { CONTEXT_SWITCH_PSEUDOCODE, TRANSITIONS, availableEvents, contextSwitchTrace, createPCB, createTree, executeInstructions, forkCount, transition, treeExit, treeFork, treeWait, type ContextSwitchState, type PCB, type ProcTree, type ProcessEvent, type ProcessState } from '@/engines/processes';
import { createRng } from '@/utils/random';
import { CODE } from '@/content/examples/code';
import { colorFor } from '@/utils/colors';
import type { TraceStep } from '@/types/trace';
import { TraceRecorder } from '@/types/trace';

const STATE_POS: Record<ProcessState, { x: number; y: number; label: string }> = {
  new: { x: 70, y: 70, label: 'New' },
  ready: { x: 250, y: 70, label: 'Ready' },
  running: { x: 450, y: 70, label: 'Running' },
  terminated: { x: 630, y: 70, label: 'Terminated' },
  waiting: { x: 350, y: 220, label: 'Waiting' },
};
const ARROWS: { from: ProcessState; to: ProcessState; label: string; bend?: number }[] = [
  { from: 'new', to: 'ready', label: 'admit' },
  { from: 'ready', to: 'running', label: 'dispatch', bend: -30 },
  { from: 'running', to: 'ready', label: 'preempt', bend: 30 },
  { from: 'running', to: 'terminated', label: 'exit' },
  { from: 'running', to: 'waiting', label: 'I/O wait' },
  { from: 'waiting', to: 'ready', label: 'I/O done' },
];

function StateDiagram({ procs, highlight }: { procs: { pcb: PCB }[]; highlight?: ProcessEvent | null }) {
  const order = procs.map((p) => `P${p.pcb.pid}`);
  return (
    <svg viewBox="0 0 700 290" className="h-auto w-full" role="img" aria-label="Process state diagram">
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--kv-faint)" /></marker>
        <marker id="arrOn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--kv-accent)" /></marker>
      </defs>
      {ARROWS.map((a) => {
        const p = STATE_POS[a.from], q = STATE_POS[a.to];
        const on = highlight && TRANSITIONS[highlight].from === a.from && TRANSITIONS[highlight].to === a.to;
        const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy);
        const ux = dx / len, uy = dy / len;
        const sx = p.x + ux * 46, sy = p.y + uy * 34, ex = q.x - ux * 46, ey = q.y - uy * 34;
        const mx = (sx + ex) / 2 + (a.bend ? -uy * a.bend : 0), my = (sy + ey) / 2 + (a.bend ? ux * a.bend : 0);
        return (
          <g key={a.label}>
            <path d={`M${sx},${sy} Q${mx},${my} ${ex},${ey}`} fill="none" stroke={on ? 'var(--kv-accent)' : 'var(--kv-faint)'} strokeWidth={on ? 3 : 1.5} markerEnd={on ? 'url(#arrOn)' : 'url(#arr)'} className={on ? 'flow-line' : ''} />
            <text x={mx} y={my - 6} textAnchor="middle" fontSize="11" fill={on ? 'var(--kv-accent)' : 'var(--kv-muted)'} fontFamily="JetBrains Mono Variable">{a.label}</text>
          </g>
        );
      })}
      {(Object.keys(STATE_POS) as ProcessState[]).map((s) => {
        const p = STATE_POS[s];
        const here = procs.filter((x) => x.pcb.state === s);
        return (
          <g key={s}>
            <ellipse cx={p.x} cy={p.y} rx="56" ry="38" fill="var(--kv-card)" stroke={s === 'running' && here.length ? 'var(--kv-accent)' : 'var(--kv-border)'} strokeWidth="2" />
            <text x={p.x} y={p.y - 14} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--kv-text)" fontFamily="Space Grotesk Variable">{p.label}</text>
            {here.map((h, i) => (
              <motion.g key={h.pcb.pid} initial={false} animate={{ x: p.x - ((here.length - 1) * 22) / 2 + i * 22, y: p.y + 10 }} transition={{ type: 'spring', stiffness: 160, damping: 18 }}>
                <circle r="10" fill={colorFor(`P${h.pcb.pid}`, order)} />
                <text y="4" textAnchor="middle" fontSize="9" fontWeight="700" fill="#06101c" fontFamily="JetBrains Mono Variable">{h.pcb.pid}</text>
              </motion.g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function PcbCard({ pcb, title, live }: { pcb: PCB; title: string; live?: boolean }) {
  return (
    <div className={`rounded-xl border bg-card p-3 ${live ? 'border-accent shadow-glow' : 'border-line'}`}>
      <div className="kicker mb-1">{title}</div>
      <KV k="Process ID" v={pcb.pid} />
      <KV k="Name" v={pcb.name} />
      <KV k="State" v={pcb.state} />
      <KV k="Program counter" v={`0x${pcb.registers.PC.toString(16)}`} />
      <KV k="Registers" v={`SP=0x${pcb.registers.SP.toString(16)} AX=${pcb.registers.AX} BX=${pcb.registers.BX}`} />
      <KV k="Priority" v={pcb.priority} />
      <KV k="Memory" v={`base 0x${pcb.memoryBase.toString(16)} · limit 0x${pcb.memoryLimit.toString(16)}`} />
      <KV k="CPU time used" v={`${pcb.cpuTime} instr`} />
      <KV k="Open files" v={pcb.openFiles.join(', ')} />
    </div>
  );
}

function ContextSwitchView({ s }: { s: TraceStep<ContextSwitchState> }) {
  const st = s.state;
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <PcbCard pcb={st.pcbA} title={`PCB · ${st.pcbA.name}`} live={st.phase === 'save-A'} />
      <div className={`rounded-xl border-2 bg-card p-3 ${st.cpuOwner ? 'border-accent' : 'border-warn'}`}>
        <div className="kicker mb-1">CPU registers {st.cpuOwner ? `(owned by PID ${st.cpuOwner})` : '(kernel)'}</div>
        {st.cpu && (['PC', 'SP', 'AX', 'BX'] as const).map((r) => (
          <motion.div key={r + st.cpu![r]} initial={{ backgroundColor: 'rgba(34,211,238,0.35)' }} animate={{ backgroundColor: 'rgba(34,211,238,0)' }} transition={{ duration: 0.9 }} className="flex justify-between rounded px-2 py-1 font-mono text-sm">
            <span className="text-muted">{r}</span><span>{r === 'PC' || r === 'SP' ? `0x${st.cpu![r].toString(16)}` : st.cpu![r]}</span>
          </motion.div>
        ))}
        <div className="mt-2 font-mono text-xs text-warn">phase: {st.phase}</div>
      </div>
      <PcbCard pcb={st.pcbB} title={`PCB · ${st.pcbB.name}`} live={st.phase === 'load-B'} />
    </div>
  );
}

interface LabProc { pcb: PCB }

function lifecycleDemo() {
  const rng = createRng(5);
  const rec = new TraceRecorder<{ procs: LabProc[]; event: ProcessEvent | null }>();
  let pcb = createPCB(1, 'editor', rng);
  const events: ProcessEvent[] = ['admit', 'dispatch', 'io_request', 'io_complete', 'dispatch', 'preempt', 'dispatch', 'exit'];
  rec.push({ time: 0, state: { procs: [{ pcb }], event: null }, decision: 'Process created', explanation: 'fork()/exec() created the process: it is in the New state while the OS builds its PCB and address space.' });
  events.forEach((e, i) => {
    pcb = { ...pcb, state: transition(pcb.state, e) };
    rec.push({ time: i + 1, state: { procs: [{ pcb }], event: e }, decision: `${TRANSITIONS[e].label}: ${TRANSITIONS[e].from} → ${TRANSITIONS[e].to}`, explanation: TRANSITIONS[e].why });
  });
  return rec.done();
}

function Watch() {
  const { complete } = useModuleCtx();
  const [lifecycle, cs] = useMemo(() => {
    const rng = createRng(11);
    const a = createPCB(7, 'browser', rng);
    const b = { ...createPCB(9, 'music', rng), cpuTime: 42 };
    return [lifecycleDemo(), contextSwitchTrace(a, b, 3)] as const;
  }, []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="lifecycle-demo" title="Process lifecycle" subtitle="New → Ready → Running → Waiting → Ready → Running → Terminated" steps={lifecycle} onComplete={() => complete('watch')} render={(s) => <StateDiagram procs={s.state.procs} highlight={s.state.event} />} />
      <ConceptTheater id="context-switch" title="Context switch: save A, restore B" subtitle="Watch PC and register values move between the CPU and the PCBs" steps={cs} onComplete={() => complete('watch')} render={(s) => <ContextSwitchView s={s} />} />
    </div>
  );
}

function Experiment() {
  const { experiment } = useModuleCtx();
  const [procs, setProcs] = useState<LabProc[]>(() => [{ pcb: createPCB(1, 'P1', createRng(1)) }]);
  const [sel, setSel] = useState(1);
  const [last, setLast] = useState<ProcessEvent | null>(null);
  const [log, setLog] = useState<string[]>(['P1 created in state New.']);
  const [err, setErr] = useState<string | null>(null);
  const selected = procs.find((p) => p.pcb.pid === sel) ?? procs[0];
  const fire = (pid: number, e: ProcessEvent) => {
    setErr(null);
    if (e === 'dispatch' && procs.some((p) => p.pcb.state === 'running')) {
      setErr('Only one process can be Running on this single-core CPU. Preempt, block or exit the running process first.');
      return;
    }
    setProcs(procs.map((p) => {
      if (p.pcb.pid !== pid) return p;
      let pcb = { ...p.pcb, state: transition(p.pcb.state, e) };
      if (e === 'preempt' || e === 'io_request' || e === 'exit') pcb = executeInstructions(pcb, 5);
      return { pcb };
    }));
    setLast(e);
    setLog((l) => [`P${pid}: ${TRANSITIONS[e].from} → ${TRANSITIONS[e].to} (${TRANSITIONS[e].label}). ${TRANSITIONS[e].why}`, ...l].slice(0, 12));
    experiment('lifecycle');
  };
  const add = () => {
    if (procs.length >= 8) return;
    const pid = Math.max(...procs.map((p) => p.pcb.pid), 0) + 1;
    setProcs([...procs, { pcb: createPCB(pid, `P${pid}`, createRng(pid * 7)) }]);
    setSel(pid);
    setLog((l) => [`P${pid} created in state New.`, ...l]);
  };
  return (
    <div className="space-y-5">
      <Card kicker="Process Lifecycle Theater" title="Create processes and trigger state transitions" actions={<button className="btn-ghost" onClick={add} disabled={procs.length >= 8}><Plus size={15} /> New process</button>}>
        <StateDiagram procs={procs} highlight={last} />
        {err && <div className="mt-2"><Callout tone="err">{err}</Callout></div>}
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {procs.map((p) => (
            <div key={p.pcb.pid} className={`flex flex-wrap items-center gap-2 rounded-xl border p-2 ${sel === p.pcb.pid ? 'border-accent' : 'border-line'}`}>
              <button className="font-mono text-sm font-bold" style={{ color: colorFor(`P${p.pcb.pid}`, procs.map((x) => `P${x.pcb.pid}`)) }} onClick={() => setSel(p.pcb.pid)} aria-label={`Inspect P${p.pcb.pid}`}>P{p.pcb.pid}</button>
              <span className="chip">{p.pcb.state}</span>
              {availableEvents(p.pcb.state).map((e) => <button key={e} className="btn-ghost px-2 py-1 text-xs" onClick={() => fire(p.pcb.pid, e)}>{TRANSITIONS[e].label}</button>)}
              {p.pcb.state === 'terminated' && <button className="icon-btn ml-auto h-7 w-7" aria-label={`Remove P${p.pcb.pid}`} onClick={() => setProcs(procs.filter((x) => x.pcb.pid !== p.pcb.pid))}><Trash2 size={14} /></button>}
            </div>
          ))}
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        {selected && <PcbCard pcb={selected.pcb} title={`PCB Inspector · P${selected.pcb.pid}`} live={selected.pcb.state === 'running'} />}
        <Card kicker="Event log" title="Why each transition happened">
          <ul className="space-y-1.5 text-sm">{log.map((l, i) => <li key={i} className={i === 0 ? 'text-fg' : 'text-muted'}>{l}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}

function Code() {
  const { complete } = useModuleCtx();
  const steps = useMemo(() => {
    const rng = createRng(3);
    return contextSwitchTrace(createPCB(3, 'A', rng), createPCB(4, 'B', rng), 2);
  }, []);
  return <ExecutionStudio title="Context switch, instruction by instruction" steps={steps} pseudocode={CONTEXT_SWITCH_PSEUDOCODE} c={CODE.process.c} python={CODE.process.python} onComplete={() => complete('code')} center={(s) => <ContextSwitchView s={s} />} />;
}

function TreeView({ t, onFork, onExit, onWait }: { t: ProcTree; onFork: (pid: number) => void; onExit: (pid: number) => void; onWait: (pid: number) => void }) {
  const render = (pid: number, depth: number): React.ReactNode => {
    const p = t.procs.find((x) => x.pid === pid)!;
    const kids = t.procs.filter((x) => x.ppid === pid);
    return (
      <li key={pid} style={{ marginLeft: depth ? 18 : 0 }} className="mt-1.5">
        <div className={`inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-2 py-1 text-sm ${p.status === 'zombie' ? 'border-warn bg-warn/10' : 'border-line bg-card'}`}>
          <span className="font-mono font-bold">{p.pid}</span><span className="text-muted">{p.name}</span>
          {p.status === 'zombie' && <span className="chip border-warn text-warn">zombie · exit {p.exitCode}</span>}
          {p.status === 'running' && (
            <>
              <button className="btn-subtle px-1.5 py-0.5 text-xs" onClick={() => onFork(pid)}>fork()</button>
              <button className="btn-subtle px-1.5 py-0.5 text-xs" onClick={() => onWait(pid)}>wait()</button>
              {pid !== 1 && <button className="btn-subtle px-1.5 py-0.5 text-xs text-err" onClick={() => onExit(pid)}>exit()</button>}
            </>
          )}
        </div>
        {kids.length > 0 && <ul className="border-l border-line pl-2">{kids.map((k) => render(k.pid, depth + 1))}</ul>}
      </li>
    );
  };
  return <ul>{render(1, 0)}</ul>;
}

function Analyze() {
  const { experiment } = useModuleCtx();
  const [t, setT] = useState<ProcTree>(createTree);
  const [err, setErr] = useState<string | null>(null);
  const [forks, setForks] = useState(3);
  const act = (f: () => ProcTree) => {
    try {
      setT(f());
      setErr(null);
      experiment('fork-tree');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const zombies = t.procs.filter((p) => p.status === 'zombie').length;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <Card kicker="Fork, Zombie & Orphan Lab" title="Process tree" actions={<button className="btn-ghost py-1" onClick={() => setT(createTree())}>Reset</button>}>
        <TreeView t={t} onFork={(pid) => act(() => treeFork(t, pid))} onExit={(pid) => act(() => treeExit(t, pid))} onWait={(pid) => act(() => treeWait(t, pid))} />
        {err && <div className="mt-3"><Callout tone="err">{err}</Callout></div>}
        <p className="mt-3 text-sm text-muted">{t.procs.length} processes · {zombies} zombie{zombies === 1 ? '' : 's'}. Try: fork from the shell, exit the child (zombie!), then wait() in the shell. Or exit a parent and watch its children get adopted by init.</p>
      </Card>
      <div className="space-y-5">
        <Card kicker="Kernel log" title="What happened">
          <ul className="max-h-72 space-y-1.5 overflow-auto text-sm">{[...t.log].reverse().map((l, i) => <li key={i} className={i === 0 ? '' : 'text-muted'}>{l}</li>)}</ul>
        </Card>
        <Card kicker="Calculator" title="How many processes after n forks?">
          <NumberField label="Sequential fork() calls (n)" value={forks} min={0} max={10} onChange={(n) => setForks(Math.max(0, Math.min(10, n || 0)))} />
          <p className="mt-2 text-sm">Every existing process executes each later fork, so the count doubles: <b className="font-mono">2^{forks} = {forkCount(forks)}</b> processes, <b className="font-mono">{forkCount(forks) - 1}</b> of them new.</p>
        </Card>
      </div>
    </div>
  );
}

export default function ProcessPage() {
  return <ModuleLayout module="processes" watch={<Watch />} experiment={<Experiment />} code={<Code />} analyze={<Analyze />} />;
}
