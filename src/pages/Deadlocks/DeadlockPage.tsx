import { useCallback, useMemo, useState } from 'react';
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Connection, type Edge, type Node, type NodeProps, type NodeChangeset } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, NumberField, Select, Stat } from '@/components/common/ui';
import { ConfigBar } from '@/components/common/ConfigBar';
import { analyzeRag, BANKER_PSEUDOCODE, bankerRequest, bankerSafety, computeNeed, TEXTBOOK_BANKER, validateBanker, validateRag, type BankerInput, type RagGraph, type SafetyState } from '@/engines/deadlock';
import { useSafe } from '@/hooks/useSafe';
import { useGuide } from '@/stores/guide';
import { CODE } from '@/content/examples/code';
import type { TraceStep } from '@/types/trace';

const isBankerInput = (d: unknown): d is BankerInput => {
  const b = d as BankerInput;
  const isMat = (m: unknown) => Array.isArray(m) && m.every((r) => Array.isArray(r) && r.every((x) => typeof x === 'number'));
  return !!b && isMat(b.allocation) && isMat(b.max) && Array.isArray(b.available) && b.available.every((x) => typeof x === 'number') && validateBanker(b).length === 0;
};
const vec = (v: number[]) => `(${v.join(', ')})`;

/* ───────────── Banker views ───────────── */

function MatrixTable({ input, s }: { input: BankerInput; s?: TraceStep<SafetyState> }) {
  const need = computeNeed(input.allocation, input.max);
  const m = input.available.length;
  const head = Array.from({ length: m }, (_, j) => String.fromCharCode(65 + j));
  return (
    <div className="overflow-x-auto">
      <table className="table-kv text-center font-mono text-xs">
        <thead>
          <tr><th rowSpan={2}>Proc</th><th colSpan={m}>Allocation</th><th colSpan={m}>Max</th><th colSpan={m}>Need</th>{s && <th rowSpan={2}>Finish</th>}</tr>
          <tr>{[0, 1, 2].flatMap((g) => head.map((h) => <th key={`${g}${h}`}>{h}</th>))}</tr>
        </thead>
        <tbody>
          {input.allocation.map((row, i) => {
            const checking = s?.state.checking === i;
            const done = s?.state.finish[i];
            const eligible = s?.state.eligible.includes(i);
            return (
              <tr key={i} className={checking ? (s?.decision.includes('wait') ? 'bg-err/15' : 'bg-accent/15') : done ? 'opacity-60' : ''}>
                <td className="font-bold">P{i}{eligible && !done ? ' ●' : ''}</td>
                {row.map((x, j) => <td key={`a${j}`}>{x}</td>)}
                {input.max[i].map((x, j) => <td key={`m${j}`}>{x}</td>)}
                {need[i].map((x, j) => <td key={`n${j}`} className={checking && s && x > s.state.work[j] ? 'font-bold text-err' : checking ? 'text-accent' : ''}>{x}</td>)}
                {s && <td>{done ? <span className="text-ok">✓</span> : '—'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function SafetyView({ input, s }: { input: BankerInput; s: TraceStep<SafetyState> }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="rounded-xl border-2 border-accent px-4 py-2"><span className="kicker mr-2">Work</span><span className="font-mono text-lg font-bold text-accent">{vec(s.state.work)}</span></div>
        <div className="text-sm text-muted">Safe sequence: <span className="font-mono text-fg">⟨{s.state.sequence.map((x) => `P${x}`).join(', ')}⟩</span></div>
      </div>
      <MatrixTable input={input} s={s} />
      <p className="text-[11px] text-muted">● = Need ≤ Work right now (could finish next).</p>
    </div>
  );
}

function MatrixEditor({ input, onChange }: { input: BankerInput; onChange: (b: BankerInput) => void }) {
  const n = input.allocation.length;
  const m = input.available.length;
  const resize = (np: number, nr: number) => {
    const fit = (mat: number[][]) => Array.from({ length: np }, (_, i) => Array.from({ length: nr }, (_, j) => mat[i]?.[j] ?? 0));
    onChange({ allocation: fit(input.allocation), max: fit(input.max), available: Array.from({ length: nr }, (_, j) => input.available[j] ?? 0) });
  };
  const cell = (mat: 'allocation' | 'max', i: number, j: number) => (
    <input aria-label={`${mat} P${i} resource ${String.fromCharCode(65 + j)}`} type="number" min={0} className="input w-12 px-1 py-0.5 text-center font-mono text-xs" value={input[mat][i][j]} onChange={(e) => onChange({ ...input, [mat]: input[mat].map((r, a) => (a === i ? r.map((x, b) => (b === j ? Math.max(0, Math.floor(+e.target.value || 0)) : x)) : r)) })} />
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Processes" value={n} min={1} max={8} onChange={(v) => resize(Math.max(1, Math.min(8, v || 1)), m)} className="w-28" />
        <NumberField label="Resource types" value={m} min={1} max={5} onChange={(v) => resize(n, Math.max(1, Math.min(5, v || 1)))} className="w-32" />
        <button className="btn-ghost" onClick={() => onChange(TEXTBOOK_BANKER)}>Textbook example</button>
      </div>
      <div className="overflow-x-auto">
        <table className="table-kv text-center text-xs">
          <thead><tr><th>Proc</th><th colSpan={m}>Allocation</th><th colSpan={m}>Max</th></tr></thead>
          <tbody>{input.allocation.map((_, i) => <tr key={i}><td className="font-mono font-bold">P{i}</td>{Array.from({ length: m }, (_, j) => <td key={`a${j}`}>{cell('allocation', i, j)}</td>)}{Array.from({ length: m }, (_, j) => <td key={`m${j}`}>{cell('max', i, j)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs"><span className="kicker">Available</span>{input.available.map((a, j) => (
        <label key={j} className="flex items-center gap-1 font-mono">{String.fromCharCode(65 + j)}<input aria-label={`available ${String.fromCharCode(65 + j)}`} type="number" min={0} className="input w-14 px-1 py-0.5 text-center text-xs" value={a} onChange={(e) => onChange({ ...input, available: input.available.map((x, b) => (b === j ? Math.max(0, Math.floor(+e.target.value || 0)) : x)) })} /></label>
      ))}</div>
    </div>
  );
}

/* ───────────── RAG builder ───────────── */

type RagNodeData = { label: string; kind: 'process' | 'resource'; instances?: number; tone: 'normal' | 'cycle' | 'deadlocked' };

function ProcessNode({ data }: NodeProps<Node<RagNodeData>>) {
  const ring = data.tone === 'deadlocked' ? 'border-err text-err' : data.tone === 'cycle' ? 'border-warn' : 'border-accent';
  return (
    <div className={`flex h-14 w-14 items-center justify-center rounded-full border-2 bg-card font-mono text-sm font-bold ${ring}`}>
      <Handle type="target" position={Position.Top} />
      {data.label}
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

function ResourceNode({ data }: NodeProps<Node<RagNodeData>>) {
  const ring = data.tone === 'cycle' ? 'border-warn' : 'border-accent2';
  return (
    <div className={`min-w-16 rounded-lg border-2 bg-card px-2 py-1 text-center ${ring}`}>
      <Handle type="target" position={Position.Top} />
      <div className="font-mono text-sm font-bold">{data.label}</div>
      <div className="flex justify-center gap-1">{Array.from({ length: data.instances ?? 1 }, (_, i) => <span key={i} className="h-2 w-2 rounded-full bg-accent2" />)}</div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { process: ProcessNode, resource: ResourceNode };

interface RagPreset { name: string; graph: RagGraph; pos: Record<string, { x: number; y: number }> }
const PRESETS: RagPreset[] = [
  {
    name: 'Deadlock (single instances)',
    graph: { processes: ['P1', 'P2', 'P3'], resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }, { id: 'R3', instances: 1 }], edges: [{ from: 'R1', to: 'P1', kind: 'assignment' }, { from: 'P1', to: 'R2', kind: 'request' }, { from: 'R2', to: 'P2', kind: 'assignment' }, { from: 'P2', to: 'R3', kind: 'request' }, { from: 'R3', to: 'P3', kind: 'assignment' }, { from: 'P3', to: 'R1', kind: 'request' }] },
    pos: { P1: { x: 40, y: 40 }, R2: { x: 240, y: 40 }, P2: { x: 420, y: 140 }, R3: { x: 240, y: 260 }, P3: { x: 40, y: 260 }, R1: { x: -60, y: 150 } },
  },
  {
    name: 'Cycle but no deadlock (multi-instance)',
    graph: { processes: ['P1', 'P2', 'P3', 'P4'], resources: [{ id: 'R1', instances: 2 }, { id: 'R2', instances: 2 }], edges: [{ from: 'P1', to: 'R1', kind: 'request' }, { from: 'R1', to: 'P2', kind: 'assignment' }, { from: 'R1', to: 'P3', kind: 'assignment' }, { from: 'P3', to: 'R2', kind: 'request' }, { from: 'R2', to: 'P1', kind: 'assignment' }, { from: 'R2', to: 'P4', kind: 'assignment' }] },
    pos: { P1: { x: 0, y: 130 }, R1: { x: 180, y: 20 }, P2: { x: 380, y: 0 }, P3: { x: 380, y: 140 }, R2: { x: 180, y: 260 }, P4: { x: 380, y: 290 } },
  },
  {
    name: 'No cycle',
    graph: { processes: ['P1', 'P2'], resources: [{ id: 'R1', instances: 1 }, { id: 'R2', instances: 1 }], edges: [{ from: 'R1', to: 'P1', kind: 'assignment' }, { from: 'P2', to: 'R1', kind: 'request' }, { from: 'R2', to: 'P2', kind: 'assignment' }] },
    pos: { P1: { x: 0, y: 40 }, R1: { x: 200, y: 40 }, P2: { x: 400, y: 40 }, R2: { x: 400, y: 220 } },
  },
];

function RagBuilder() {
  const { experiment } = useModuleCtx();
  const [graph, setGraph] = useState<RagGraph>(PRESETS[0].graph);
  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>(PRESETS[0].pos);
  const [newRes, setNewRes] = useState(1);
  const [msg, setMsg] = useState<string | null>(null);
  const analysis = useMemo(() => analyzeRag(graph), [graph]);
  const errors = validateRag(graph);
  const cycleSet = new Set(analysis.cycle ?? []);
  const nodes: Node<RagNodeData>[] = [
    ...graph.processes.map((p, i) => ({ id: p, type: 'process', position: pos[p] ?? { x: 60 + i * 110, y: 0 }, data: { label: p, kind: 'process' as const, tone: analysis.deadlocked.includes(p) ? ('deadlocked' as const) : cycleSet.has(p) ? ('cycle' as const) : ('normal' as const) } })),
    ...graph.resources.map((r, i) => ({ id: r.id, type: 'resource', position: pos[r.id] ?? { x: 60 + i * 110, y: 200 }, data: { label: r.id, kind: 'resource' as const, instances: r.instances, tone: cycleSet.has(r.id) ? ('cycle' as const) : ('normal' as const) } })),
  ];
  const cycleEdge = (a: string, b: string) => { const c = analysis.cycle ?? []; for (let i = 0; i + 1 < c.length; i++) if (c[i] === a && c[i + 1] === b) return true; return false; };
  const edges: Edge[] = graph.edges.map((e, i) => ({
    id: `e${i}`, source: e.from, target: e.to, animated: e.kind === 'request', label: e.kind, labelStyle: { fontSize: 9, fill: 'var(--kv-muted)' }, labelBgStyle: { fill: 'var(--kv-bg)' },
    markerEnd: { type: MarkerType.ArrowClosed, color: cycleEdge(e.from, e.to) ? 'var(--kv-err)' : 'var(--kv-accent)' },
    style: { stroke: cycleEdge(e.from, e.to) ? 'var(--kv-err)' : e.kind === 'request' ? 'var(--kv-warn)' : 'var(--kv-accent)', strokeWidth: 2, strokeDasharray: e.kind === 'request' ? '5 4' : undefined },
  }));
  const onNodesChange = useCallback((ch: NodeChangeset<Node<RagNodeData>>) => {
    const moves = ch.getByType('position').filter((c) => c.position);
    if (moves.length) setPos((prev) => ({ ...prev, ...Object.fromEntries(moves.map((c) => [c.id, c.position!])) }));
  }, []);
  const isProc = (id: string) => graph.processes.includes(id);
  const onConnect = (c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return;
    if (isProc(c.source) === isProc(c.target)) { setMsg('Edges must connect a process and a resource (P → R is a request, R → P is an assignment).'); return; }
    if (graph.edges.some((e) => e.from === c.source && e.to === c.target)) { setMsg('That edge already exists.'); return; }
    const kind = isProc(c.source) ? 'request' : 'assignment';
    const next = { ...graph, edges: [...graph.edges, { from: c.source, to: c.target, kind } as const] };
    const err = validateRag(next);
    if (err.length) { setMsg(err[0]); return; }
    setMsg(null);
    setGraph(next);
    experiment('rag');
  };
  const load = (p: RagPreset) => { setGraph(p.graph); setPos(p.pos); setMsg(null); experiment('rag'); };
  const addProcess = () => { const id = `P${Math.max(0, ...graph.processes.map((p) => +p.slice(1))) + 1}`; setGraph({ ...graph, processes: [...graph.processes, id] }); setPos({ ...pos, [id]: { x: 20 + graph.processes.length * 90, y: -60 } }); };
  const addResource = () => { const id = `R${Math.max(0, ...graph.resources.map((r) => +r.id.slice(1))) + 1}`; setGraph({ ...graph, resources: [...graph.resources, { id, instances: Math.max(1, Math.min(5, newRes)) }] }); setPos({ ...pos, [id]: { x: 20 + graph.resources.length * 90, y: 340 } }); };
  return (
    <Card kicker="Resource allocation graph builder" title="Drag between nodes to add edges · click an edge to delete it">
      <div className="mb-3 flex flex-wrap items-end gap-2">
        {PRESETS.map((p) => <button key={p.name} className="btn-ghost text-xs" onClick={() => load(p)}>{p.name}</button>)}
        <button className="btn-ghost text-xs" disabled={graph.processes.length >= 8} onClick={addProcess}>+ Process</button>
        <NumberField label="Instances" value={newRes} min={1} max={5} onChange={setNewRes} className="w-24" />
        <button className="btn-ghost text-xs" disabled={graph.resources.length >= 6} onClick={addResource}>+ Resource</button>
        <button className="btn-ghost text-xs" onClick={() => setGraph({ ...graph, edges: [] })}>Clear edges</button>
      </div>
      <div className="h-[420px] overflow-hidden rounded-xl border border-line bg-bg2">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onConnect={onConnect} onEdgeClick={(_, e) => setGraph({ ...graph, edges: graph.edges.filter((_, i) => `e${i}` !== e.id) })} fitView proOptions={{ hideAttribution: true }}>
          <Background gap={20} color="var(--kv-border)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <div className="mt-3 space-y-2">
        {msg && <Callout tone="warn">{msg}</Callout>}
        <ErrorList errors={errors} />
        <Callout tone={analysis.verdict === 'cycle-deadlock' ? 'err' : analysis.verdict === 'cycle-no-deadlock' ? 'warn' : 'ok'} title={analysis.verdict === 'cycle-deadlock' ? 'Deadlock detected' : analysis.verdict === 'cycle-no-deadlock' ? 'Cycle, but no deadlock' : 'No deadlock'}>{analysis.explanation}</Callout>
        <p className="text-xs text-muted">Solid arrows R → P: assignment (an instance is held). Dashed arrows P → R: request (waiting). Drag from a node's bottom handle to another node's top handle.</p>
      </div>
    </Card>
  );
}

/* ───────────── Coffman ───────────── */

const COFFMAN = [
  { name: 'Mutual exclusion', desc: 'At least one resource is non-shareable.', prevent: 'Make resources shareable (read-only files, spooling).' },
  { name: 'Hold and wait', desc: 'A process holds resources while waiting for others.', prevent: 'Request everything at once, or release before requesting.' },
  { name: 'No preemption', desc: 'Resources cannot be forcibly taken away.', prevent: 'Preempt resources from waiting processes (works for CPU/memory, not printers).' },
  { name: 'Circular wait', desc: 'A closed chain of processes each waits for the next.', prevent: 'Impose a global ordering on resource acquisition.' },
];

function CoffmanCard() {
  const [on, setOn] = useState([true, true, true, true]);
  const all = on.every(Boolean);
  return (
    <Card kicker="Coffman conditions" title="All four must hold for deadlock — break any one">
      <div className="grid gap-2 sm:grid-cols-2">
        {COFFMAN.map((c, i) => (
          <button key={c.name} onClick={() => setOn(on.map((x, k) => (k === i ? !x : x)))} className={`rounded-xl border-2 p-3 text-left transition-all ${on[i] ? 'border-err/60 bg-err/5' : 'border-ok/60 bg-ok/5'}`} aria-pressed={on[i]}>
            <div className="flex items-center justify-between font-semibold">{c.name}<Badge tone={on[i] ? 'err' : 'ok'}>{on[i] ? 'holds' : 'broken'}</Badge></div>
            <p className="mt-1 text-xs text-muted">{on[i] ? c.desc : `Prevention: ${c.prevent}`}</p>
          </button>
        ))}
      </div>
      <div className="mt-3"><Callout tone={all ? 'err' : 'ok'}>{all ? 'All four conditions hold — deadlock is possible.' : `Deadlock is impossible because ${COFFMAN.filter((_, i) => !on[i]).map((c) => c.name.toLowerCase()).join(' and ')} ${on.filter((x) => !x).length > 1 ? 'are' : 'is'} broken.`}</Callout></div>
    </Card>
  );
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const publish = useGuide((g) => g.publish);
  const res = useMemo(() => bankerSafety(TEXTBOOK_BANKER), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="banker-watch" title="Banker's safety algorithm" subtitle="The classic 5-process, 3-resource example" steps={res.trace} onComplete={() => complete('watch')} onStep={(s) => publish({ facts: { banker_safe: res.safe, banker_sequence: s.state.sequence.map((x) => `P${x}`).join(', '), banker_work: vec(s.state.work) } })} render={(s) => <SafetyView input={TEXTBOOK_BANKER} s={s} />} baseMs={1000} />
      <CoffmanCard />
    </div>
  );
}

function BankerLab({ input, setInput }: { input: BankerInput; setInput: (b: BankerInput) => void }) {
  const { experiment } = useModuleCtx();
  const publish = useGuide((g) => g.publish);
  const [key, setKey] = useState(0);
  const sim = useSafe(() => bankerSafety(input), [input]);
  const errs = validateBanker(input);
  const run = () => {
    if (!sim.value) return;
    setKey((k) => k + 1);
    experiment('banker');
    const last = sim.value.trace[sim.value.trace.length - 1];
    publish({ simulation: 'banker', facts: { banker_safe: sim.value.safe, banker_sequence: sim.value.sequence.map((x) => `P${x}`).join(', '), banker_work: vec(last.state.work) } });
  };
  return (
    <Card kicker="Banker's algorithm" title="Edit Allocation, Max and Available" actions={<ConfigBar kind="banker" data={input} onLoad={setInput} validate={isBankerInput} />}>
      <MatrixEditor input={input} onChange={setInput} />
      <div className="mt-3 flex items-center gap-3"><button className="btn-primary" disabled={!!errs.length} onClick={run}>Check safety</button></div>
      <div className="mt-3"><ErrorList errors={errs} /></div>
      {key > 0 && sim.value && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Stat label="State" value={sim.value.safe ? 'SAFE' : 'UNSAFE'} tone={sim.value.safe ? 'ok' : 'err'} />
            <Stat label="Safe sequence" value={sim.value.safe ? `⟨${sim.value.sequence.map((x) => `P${x}`).join(', ')}⟩` : '—'} />
          </div>
          <ConceptTheater key={key} id="banker-lab" title="Safety check" steps={sim.value.trace} autoPlay baseMs={700} render={(s) => <SafetyView input={input} s={s} />} />
        </div>
      )}
    </Card>
  );
}

function Experiment({ input, setInput }: { input: BankerInput; setInput: (b: BankerInput) => void }) {
  return <div className="space-y-5"><RagBuilder /><BankerLab input={input} setInput={setInput} /></div>;
}

function Code({ input }: { input: BankerInput }) {
  const { complete } = useModuleCtx();
  const sim = useSafe(() => bankerSafety(input), [input]);
  if (!sim.value) return <ErrorList errors={sim.error} />;
  return <ExecutionStudio title="Banker's safety algorithm (your matrices)" steps={sim.value.trace} pseudocode={BANKER_PSEUDOCODE} c={CODE.banker.c} python={CODE.banker.python} onComplete={() => complete('code')} center={(s) => <SafetyView input={input} s={s} />} />;
}

function Analyze({ input, setInput }: { input: BankerInput; setInput: (b: BankerInput) => void }) {
  const { experiment } = useModuleCtx();
  const n = input.allocation.length;
  const m = input.available.length;
  const [pid, setPid] = useState(1);
  const [req, setReq] = useState<number[]>([1, 0, 2]);
  const request = Array.from({ length: m }, (_, j) => req[j] ?? 0);
  const [outcome, setOutcome] = useState<ReturnType<typeof bankerRequest> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const check = () => {
    try { setOutcome(bankerRequest(input, Math.min(pid, n - 1), request)); setErr(null); experiment('banker-request'); } catch (e) { setErr((e as Error).message); setOutcome(null); }
  };
  const base = useSafe(() => bankerSafety(input), [input]);
  // How many single-unit requests from each process would be granted? (computed by running the request algorithm)
  const grantTable = useMemo(() => {
    if (validateBanker(input).length) return null;
    const need = computeNeed(input.allocation, input.max);
    return input.allocation.map((_, i) => Array.from({ length: m }, (_, j) => {
      if (need[i][j] === 0) return 'no need';
      const r = Array.from({ length: m }, (_, k) => (k === j ? 1 : 0));
      const o = bankerRequest(input, i, r);
      return o.granted ? 'grant' : o.reason.includes('WAIT') ? 'wait' : 'deny';
    }));
  }, [input, m]);
  return (
    <div className="space-y-5">
      <Card kicker="Resource request checker" title="Would the Banker grant this request?">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Process" value={String(Math.min(pid, n - 1))} onChange={(v) => setPid(+v)} options={input.allocation.map((_, i) => ({ value: String(i), label: `P${i}` }))} className="w-28" />
          {request.map((x, j) => <NumberField key={j} label={`Request ${String.fromCharCode(65 + j)}`} value={x} min={0} onChange={(v) => setReq(request.map((y, k) => (k === j ? Math.max(0, v || 0) : y)))} className="w-28" />)}
          <button className="btn-primary" onClick={check}>Check request</button>
        </div>
        <div className="mt-3 space-y-3">
          <ErrorList errors={err} />
          {outcome && (
            <>
              <Callout tone={outcome.granted ? 'ok' : 'err'} title={outcome.granted ? 'GRANTED' : 'NOT GRANTED'}>{outcome.reason}</Callout>
              {outcome.newState && <div><div className="kicker mb-1">Pretend-allocated state</div><MatrixTable input={outcome.newState} /><p className="mt-1 font-mono text-xs text-muted">Available → {vec(outcome.newState.available)}</p></div>}
              {outcome.granted && outcome.newState && <button className="btn-ghost" onClick={() => { setInput(outcome.newState!); setOutcome(null); }}>Commit this allocation</button>}
            </>
          )}
        </div>
      </Card>
      <Card kicker="Analysis" title="Which single-unit requests are safe right now?">
        {base.value && <p className="mb-2 text-sm text-muted">Current state is <b className={base.value.safe ? 'text-ok' : 'text-err'}>{base.value.safe ? 'safe' : 'unsafe'}</b>. Each cell runs the resource-request algorithm for one more unit of that resource.</p>}
        {grantTable ? (
          <table className="table-kv text-center font-mono text-xs">
            <thead><tr><th>Proc</th>{Array.from({ length: m }, (_, j) => <th key={j}>+1 {String.fromCharCode(65 + j)}</th>)}</tr></thead>
            <tbody>{grantTable.map((row, i) => <tr key={i}><td>P{i}</td>{row.map((c, j) => <td key={j} className={c === 'grant' ? 'text-ok' : c === 'deny' ? 'text-err' : c === 'wait' ? 'text-warn' : 'text-faint'}>{c}</td>)}</tr>)}</tbody>
          </table>
        ) : <ErrorList errors={validateBanker(input)} />}
        <p className="mt-2 text-xs text-muted">grant = safe after allocation · deny = would make the state unsafe · wait = not enough available · no need = would exceed the declared maximum.</p>
      </Card>
      <Card kicker="Strategies compared" title="Prevention vs avoidance vs detection vs ignoring">
        <table className="table-kv text-xs">
          <thead><tr><th>Strategy</th><th>How</th><th>Cost</th><th>Used by</th></tr></thead>
          <tbody>
            <tr><td>Prevention</td><td>Break a Coffman condition by design</td><td>Low utilization, restrictive</td><td>Lock ordering in kernels</td></tr>
            <tr><td>Avoidance</td><td>Banker’s: only enter safe states</td><td>Needs max claims in advance; O(m·n²) per request</td><td>Rare in general-purpose OSes</td></tr>
            <tr><td>Detection & recovery</td><td>Run detection periodically, abort/preempt</td><td>Lost work on recovery</td><td>Databases</td></tr>
            <tr><td>Ignore (ostrich)</td><td>Assume deadlocks are rare</td><td>User reboots/kills</td><td>Most desktop OSes for user resources</td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function DeadlockPage() {
  const [input, setInput] = useState<BankerInput>(TEXTBOOK_BANKER);
  return <ModuleLayout module="deadlocks" watch={<Watch />} experiment={<Experiment input={input} setInput={setInput} />} code={<Code input={input} />} analyze={<Analyze input={input} setInput={setInput} />} />;
}
