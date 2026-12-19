import { useMemo, useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Callout, Card, ErrorList, NumberField, Segmented, Stat } from '@/components/common/ui';
import { Formula } from '@/components/common/Formula';
import { amdahl, analyzeThreadModel, simulateMulticore, type MulticoreState, type ThreadModel, type ThreadSpec } from '@/engines/threads';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { colorFor } from '@/utils/colors';
import { createRng, newSeed, randInt } from '@/utils/random';
import { fmt, pct } from '@/utils/format';
import type { TraceStep } from '@/types/trace';

const PSEUDO = ['ready ← all threads', 'while ready not empty:', '    pick up to C threads from the head of ready', '    run each picked thread on its own core for 1 unit', '    finished threads leave; others go to the tail', 'makespan ← elapsed time; speedup ← total work / makespan'];

function CoresView({ s, threads, cores, timeline }: { s: TraceStep<MulticoreState>; threads: ThreadSpec[]; cores: number; timeline: (string | null)[][] }) {
  const order = threads.map((t) => t.id);
  const upTo = s.state.time + 1;
  return (
    <div className="space-y-3">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cores, 8)}, minmax(0,1fr))` }}>
        {Array.from({ length: cores }, (_, c) => {
          const th = s.state.cores[c];
          return (
            <div key={c} className={`rounded-xl border-2 p-2 text-center transition-all ${th ? 'border-accent shadow-glow' : 'border-line'}`}>
              <div className="kicker">Core {c}</div>
              <div className="mt-1 h-7 font-mono text-sm font-bold" style={{ color: th ? colorFor(th, order) : 'var(--kv-faint)' }}>{th ?? 'idle'}</div>
            </div>
          );
        })}
      </div>
      <div className="overflow-x-auto rounded-xl border border-line bg-card p-2">
        <div className="kicker mb-1">Timeline (core × time)</div>
        {timeline.map((row, c) => (
          <div key={c} className="flex items-center gap-1 py-0.5">
            <span className="w-12 shrink-0 font-mono text-[10px] text-muted">core {c}</span>
            {row.slice(0, upTo).map((th, t) => <span key={t} title={`t=${t}: ${th ?? 'idle'}`} className="h-5 w-5 shrink-0 rounded-sm text-center font-mono text-[9px] leading-5 text-[#06101c]" style={{ background: th ? colorFor(th, order) : 'var(--kv-border)' }}>{th?.replace('T', '')}</span>)}
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-card p-3">
        <div className="kicker mb-2">One process, shared memory · private stacks</div>
        <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
          <div className="space-y-1 text-xs">
            {['Code (shared)', 'Data / globals (shared)', 'Heap (shared)', 'Open files (shared)'].map((x) => <div key={x} className="rounded border border-accent2/40 bg-accent2/10 px-2 py-1">{x}</div>)}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {threads.map((t) => (
              <div key={t.id} className="rounded-lg border px-2 py-1 text-[11px]" style={{ borderColor: colorFor(t.id, order) }}>
                <div className="font-mono font-bold" style={{ color: colorFor(t.id, order) }}>{t.id}</div>
                <div className="text-muted">stack · regs · PC</div>
                <div className="font-mono">left {s.state.remaining[t.id]}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ModelView({ model, users, kernels, blocked, cores }: { model: ThreadModel; users: number; kernels: number; blocked: number | null; cores: number }) {
  const o = analyzeThreadModel(model, users, kernels, blocked, cores);
  const W = 560, uy = 30, ky = 170;
  const ux = (i: number) => 40 + (i * (W - 80)) / Math.max(1, users - 1 || 1);
  const kx = (i: number) => 40 + (i * (W - 80)) / Math.max(1, o.kernelThreads - 1 || 1);
  const blockedK = new Set(o.blockedUserThreads.map((u) => o.mapping[u]));
  return (
    <div>
      <svg viewBox={`0 0 ${W} 210`} className="h-auto w-full" role="img" aria-label="Thread model mapping">
        <text x="6" y="14" fontSize="10" fill="var(--kv-muted)">user threads</text>
        <text x="6" y="205" fontSize="10" fill="var(--kv-muted)">kernel threads</text>
        {o.mapping.map((k, u) => <line key={u} x1={users === 1 ? W / 2 : ux(u)} y1={uy + 14} x2={o.kernelThreads === 1 ? W / 2 : kx(k)} y2={ky - 14} stroke={o.blockedUserThreads.includes(u) ? 'var(--kv-err)' : 'var(--kv-accent)'} strokeWidth="1.5" opacity="0.7" />)}
        {Array.from({ length: users }, (_, u) => (
          <g key={u}>
            <circle cx={users === 1 ? W / 2 : ux(u)} cy={uy} r="14" fill="var(--kv-card)" stroke={o.blockedUserThreads.includes(u) ? 'var(--kv-err)' : 'var(--kv-accent)'} strokeWidth="2" />
            <text x={users === 1 ? W / 2 : ux(u)} y={uy + 4} textAnchor="middle" fontSize="10" fill="var(--kv-text)">U{u + 1}</text>
          </g>
        ))}
        {Array.from({ length: o.kernelThreads }, (_, k) => (
          <g key={k}>
            <rect x={(o.kernelThreads === 1 ? W / 2 : kx(k)) - 16} y={ky - 14} width="32" height="28" rx="6" fill="var(--kv-card)" stroke={blockedK.has(k) ? 'var(--kv-err)' : 'var(--kv-accent2)'} strokeWidth="2" />
            <text x={o.kernelThreads === 1 ? W / 2 : kx(k)} y={ky + 4} textAnchor="middle" fontSize="10" fill="var(--kv-text)">K{k + 1}</text>
          </g>
        ))}
      </svg>
      <Callout tone={o.blockedUserThreads.length > 1 ? 'err' : 'info'}>{o.explanation} Threads that can run in parallel right now on {cores} core(s): <b>{o.canRunInParallel}</b>.</Callout>
    </div>
  );
}

const defaultThreads = (n: number, seed: number): ThreadSpec[] => {
  const rng = createRng(seed);
  return Array.from({ length: n }, (_, i) => ({ id: `T${i + 1}`, work: randInt(rng, 2, 6) }));
};

function Watch() {
  const { complete } = useModuleCtx();
  const th = useMemo(() => [{ id: 'T1', work: 3 }, { id: 'T2', work: 3 }, { id: 'T3', work: 3 }, { id: 'T4', work: 3 }], []);
  const one = useMemo(() => simulateMulticore(th, 1), [th]);
  const four = useMemo(() => simulateMulticore(th, 4), [th]);
  return (
    <div className="space-y-5">
      <ConceptTheater id="threads-concurrent" title="Concurrency on 1 core" subtitle="Four threads interleave — all make progress, but never at the same instant" steps={one.trace} onComplete={() => complete('watch')} render={(s) => <CoresView s={s} threads={th} cores={1} timeline={one.timeline} />} baseMs={700} />
      <ConceptTheater id="threads-parallel" title="Parallelism on 4 cores" subtitle="The same work finishes 4× sooner because threads really run simultaneously" steps={four.trace} onComplete={() => complete('watch')} render={(s) => <CoresView s={s} threads={th} cores={4} timeline={four.timeline} />} baseMs={900} />
    </div>
  );
}

function Experiment({ threads, setThreads, cores, setCores }: { threads: ThreadSpec[]; setThreads: (t: ThreadSpec[]) => void; cores: number; setCores: (n: number) => void }) {
  const { experiment } = useModuleCtx();
  const [key, setKey] = useState(0);
  const sim = useSafe(() => simulateMulticore(threads, cores), [threads, cores]);
  const [model, setModel] = useState<ThreadModel>('many-to-one');
  const [users, setUsers] = useState(4);
  const [kernels, setKernels] = useState(2);
  const [blocked, setBlocked] = useState<number | null>(null);
  return (
    <div className="space-y-5">
      <Card kicker="Multicore CPU simulator" title="Threads, cores and workloads">
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label="Threads" value={threads.length} min={1} max={12} onChange={(n) => setThreads(defaultThreads(Math.max(1, Math.min(12, n || 1)), 9))} className="w-28" />
          <NumberField label="CPU cores" value={cores} min={1} max={16} onChange={setCores} className="w-28" />
          <button className="btn-ghost" onClick={() => setThreads(defaultThreads(threads.length, newSeed()))}>Random workloads</button>
          <button className="btn-primary" disabled={!sim.value} onClick={() => { setKey((k) => k + 1); experiment('multicore'); }}>Run</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {threads.map((t, i) => <NumberField key={t.id} label={`${t.id} work`} value={t.work} min={1} max={40} className="w-24" onChange={(n) => setThreads(threads.map((x, k) => (k === i ? { ...x, work: n } : x)))} />)}
        </div>
        <div className="mt-3"><ErrorList errors={sim.error} /></div>
      </Card>
      {key > 0 && sim.value && (
        <>
          <ConceptTheater key={key} id="multicore" title={`${threads.length} threads on ${cores} core${cores > 1 ? 's' : ''}`} steps={sim.value.trace} autoPlay baseMs={600} render={(s) => <CoresView s={s} threads={threads} cores={cores} timeline={sim.value!.timeline} />} />
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Total work" value={sim.value.sequentialTime} hint="time on 1 core" />
            <Stat label="Makespan" value={sim.value.makespan} tone="accent" />
            <Stat label="Speedup" value={`${fmt(sim.value.speedup)}×`} tone="ok" />
            <Stat label="Efficiency" value={pct(sim.value.efficiency)} />
          </div>
        </>
      )}
      <Card kicker="Threading models lab" title="Many-to-one · One-to-one · Many-to-many" actions={<Segmented label="Threading model" value={model} onChange={(m) => { setModel(m); setBlocked(null); experiment('thread-models'); }} options={[{ value: 'many-to-one', label: 'M:1' }, { value: 'one-to-one', label: '1:1' }, { value: 'many-to-many', label: 'M:N' }]} />}>
        <div className="mb-3 flex flex-wrap items-end gap-3">
          <NumberField label="User threads" value={users} min={1} max={8} onChange={(n) => { setUsers(Math.max(1, Math.min(8, n || 1))); setBlocked(null); }} className="w-28" />
          {model === 'many-to-many' && <NumberField label="Kernel threads" value={kernels} min={1} max={8} onChange={(n) => setKernels(Math.max(1, Math.min(8, n || 1)))} className="w-28" />}
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: users }, (_, i) => <button key={i} className={`btn-ghost px-2 py-1 text-xs ${blocked === i ? 'border-err text-err' : ''}`} onClick={() => setBlocked(blocked === i ? null : i)}>{blocked === i ? `U${i + 1} blocked` : `Block U${i + 1}`}</button>)}
          </div>
        </div>
        <ModelView model={model} users={users} kernels={kernels} blocked={blocked} cores={cores} />
      </Card>
    </div>
  );
}

function Code({ threads, cores }: { threads: ThreadSpec[]; cores: number }) {
  const { complete } = useModuleCtx();
  const sim = useSafe(() => simulateMulticore(threads, cores), [threads, cores]);
  if (!sim.value) return <ErrorList errors={sim.error} />;
  const lineOf = (s: TraceStep<MulticoreState>) => (s.state.done.length === threads.length ? 6 : s.explanation.includes('finished') ? 5 : 4);
  return <ExecutionStudio title={`Time-sliced thread scheduler · ${cores} core(s)`} steps={sim.value.trace} pseudocode={PSEUDO} c={CODE.threads.c} python={CODE.threads.python} lineOf={lineOf} onComplete={() => complete('code')} center={(s) => <CoresView s={s} threads={threads} cores={cores} timeline={sim.value!.timeline} />} />;
}

function Analyze({ threads }: { threads: ThreadSpec[] }) {
  const [serial, setSerial] = useState(10);
  const data = [1, 2, 4, 8, 16, 32, 64].map((n) => ({ cores: n, '5% serial': +fmt(amdahl(0.05, n)), '10% serial': +fmt(amdahl(0.1, n)), '25% serial': +fmt(amdahl(0.25, n)), [`yours (${serial}%)`]: +fmt(amdahl(serial / 100, n)) }));
  const rows = [1, 2, 4, 8].map((c) => { const r = simulateMulticore(threads, c); return { c, ...r }; });
  return (
    <div className="space-y-5">
      <Card kicker="Amdahl's law explorer" title="Why more cores eventually stop helping">
        <div className="mb-3 flex flex-wrap items-end gap-4">
          <NumberField label="Serial fraction (%)" value={serial} min={0} max={100} onChange={(n) => setSerial(Math.max(0, Math.min(100, n || 0)))} className="w-40" />
          <Formula tex={`S(N) = \\frac{1}{${fmt(serial / 100)} + \\frac{${fmt(1 - serial / 100)}}{N}} \\;\\Rightarrow\\; S(\\infty) = ${serial ? fmt(100 / serial) : '\\infty'}`} />
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ left: -10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
              <XAxis dataKey="cores" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} label={{ value: 'cores', position: 'insideBottomRight', fill: 'var(--kv-muted)', fontSize: 11 }} />
              <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
              <Legend />
              <Line dataKey="5% serial" stroke="#34D399" dot={false} strokeWidth={2} />
              <Line dataKey="10% serial" stroke="#22D3EE" dot={false} strokeWidth={2} />
              <Line dataKey="25% serial" stroke="#FBBF24" dot={false} strokeWidth={2} />
              <Line dataKey={`yours (${serial}%)`} stroke="#A78BFA" strokeWidth={3} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card kicker="Your workload" title="Concurrency vs parallelism, measured by the simulator">
        <table className="table-kv font-mono text-xs">
          <thead><tr><th>Cores</th><th>Makespan</th><th>Speedup</th><th>Efficiency</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.c}><td>{r.c}</td><td>{r.makespan}</td><td>{fmt(r.speedup)}×</td><td>{pct(r.efficiency)}</td></tr>)}</tbody>
        </table>
        <p className="mt-3 text-sm text-muted">With one core the threads are only concurrent (interleaved), so the makespan equals the total work. Speedup is capped by the number of threads and by the longest thread (it cannot be split further in this model); efficiency drops when cores sit idle.</p>
      </Card>
    </div>
  );
}

export default function ThreadsPage() {
  const [threads, setThreads] = useState<ThreadSpec[]>(() => defaultThreads(5, 9));
  const [cores, setCores] = useState(2);
  return <ModuleLayout module="threads" watch={<Watch />} experiment={<Experiment threads={threads} setThreads={setThreads} cores={cores} setCores={setCores} />} code={<Code threads={threads} cores={cores} />} analyze={<Analyze threads={threads} />} />;
}
