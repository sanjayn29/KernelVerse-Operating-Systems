import { Play, Zap } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { GanttChart } from '@/components/charts/GanttChart';
import { Callout, Card, ErrorList, NumberField, Select, Stat } from '@/components/common/ui';
import { Formula } from '@/components/common/Formula';
import { ExportMenu } from '@/components/common/ExportMenu';
import { ConfigBar } from '@/components/common/ConfigBar';
import { ProcessEditor } from './ProcessEditor';
import { SchedulerStage } from './SchedulerStage';
import { ALGORITHMS, SAMPLE_PROCESSES, SCHEDULER_PSEUDOCODE, SCHED_LINE_MAP, algorithmName, compareAll, conclusions, randomProcesses, runScheduler, validateProcesses, type Proc, type SchedResult, type SchedulingAlgorithm } from '@/engines/scheduling';
import { useSafe } from '@/hooks/useSafe';
import { useStressWorker } from '@/hooks/useStressWorker';
import { useGuide } from '@/stores/guide';
import { CODE } from '@/content/examples/code';
import { createRng, newSeed } from '@/utils/random';
import { fmt, pct } from '@/utils/format';
import { downloadCSV, downloadPDF, svgToPng } from '@/utils/export';
import { colorFor } from '@/utils/colors';

interface Config { procs: Proc[]; algorithm: SchedulingAlgorithm; quantum: number; contextSwitch: number }

const PRESETS: { name: string; cfg: Config }[] = [
  { name: 'Mixed workload (default)', cfg: { procs: SAMPLE_PROCESSES, algorithm: 'RR', quantum: 2, contextSwitch: 0 } },
  { name: 'Convoy effect (FCFS 24, 3, 3)', cfg: { procs: [{ id: 'P1', arrival: 0, burst: 24, priority: 1, queue: 1 }, { id: 'P2', arrival: 0, burst: 3, priority: 1, queue: 1 }, { id: 'P3', arrival: 0, burst: 3, priority: 1, queue: 1 }], algorithm: 'FCFS', quantum: 4, contextSwitch: 0 } },
  { name: 'Textbook SRTF (avg WT 6.5)', cfg: { procs: [{ id: 'P1', arrival: 0, burst: 8, priority: 1, queue: 1 }, { id: 'P2', arrival: 1, burst: 4, priority: 1, queue: 1 }, { id: 'P3', arrival: 2, burst: 9, priority: 1, queue: 1 }, { id: 'P4', arrival: 3, burst: 5, priority: 1, queue: 1 }], algorithm: 'SRTF', quantum: 2, contextSwitch: 0 } },
  { name: 'Textbook priority (avg WT 8.2)', cfg: { procs: [{ id: 'P1', arrival: 0, burst: 10, priority: 3, queue: 1 }, { id: 'P2', arrival: 0, burst: 1, priority: 1, queue: 1 }, { id: 'P3', arrival: 0, burst: 2, priority: 4, queue: 1 }, { id: 'P4', arrival: 0, burst: 1, priority: 5, queue: 1 }, { id: 'P5', arrival: 0, burst: 5, priority: 2, queue: 1 }], algorithm: 'PRIO_NP', quantum: 2, contextSwitch: 0 } },
  { name: 'HRRN (Stallings A–E)', cfg: { procs: [{ id: 'P1', arrival: 0, burst: 3, priority: 1, queue: 1 }, { id: 'P2', arrival: 2, burst: 6, priority: 1, queue: 1 }, { id: 'P3', arrival: 4, burst: 4, priority: 1, queue: 1 }, { id: 'P4', arrival: 6, burst: 5, priority: 1, queue: 1 }, { id: 'P5', arrival: 8, burst: 2, priority: 1, queue: 1 }], algorithm: 'HRRN', quantum: 2, contextSwitch: 0 } },
];

const isConfig = (d: unknown): d is Config => {
  const c = d as Config;
  return !!c && Array.isArray(c.procs) && typeof c.algorithm === 'string' && ALGORITHMS.some((a) => a.id === c.algorithm) && c.procs.every((p) => typeof p.id === 'string' && typeof p.burst === 'number');
};

function Controls({ cfg, setCfg }: { cfg: Config; setCfg: (c: Config) => void }) {
  const meta = ALGORITHMS.find((a) => a.id === cfg.algorithm)!;
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Select label="Algorithm" value={cfg.algorithm} onChange={(a) => setCfg({ ...cfg, algorithm: a })} options={ALGORITHMS.map((a) => ({ value: a.id, label: a.name }))} />
      <NumberField label={meta.usesQuantum ? 'Time quantum' : 'Time quantum (unused)'} value={cfg.quantum} min={1} max={20} onChange={(n) => setCfg({ ...cfg, quantum: n })} />
      <NumberField label="Context switch overhead" value={cfg.contextSwitch} min={0} max={5} onChange={(n) => setCfg({ ...cfg, contextSwitch: n })} />
      <Select label="Teaching preset" value="" onChange={(name) => { const p = PRESETS.find((x) => x.name === name); if (p) setCfg(p.cfg); }} options={[{ value: '', label: 'Load a preset…' }, ...PRESETS.map((p) => ({ value: p.name, label: p.name }))]} />
    </div>
  );
}

function MetricsTable({ res }: { res: SchedResult }) {
  return (
    <div className="overflow-x-auto">
      <table className="table-kv font-mono text-xs">
        <thead><tr><th>Process</th><th>AT</th><th>BT</th><th>Start</th><th>CT</th><th>TAT = CT − AT</th><th>WT = TAT − BT</th><th>RT = start − AT</th></tr></thead>
        <tbody>
          {res.results.map((r) => (
            <tr key={r.id}>
              <td className="font-bold" style={{ color: colorFor(r.id, res.results.map((x) => x.id)) }}>{r.id}</td>
              <td>{r.arrival}</td><td>{r.burst}</td><td>{r.firstStart}</td><td>{r.completion}</td>
              <td>{r.completion} − {r.arrival} = <b>{r.turnaround}</b></td>
              <td>{r.turnaround} − {r.burst} = <b>{r.waiting}</b></td>
              <td>{r.firstStart} − {r.arrival} = <b>{r.response}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Experiment({ cfg, setCfg, result, error }: { cfg: Config; setCfg: (c: Config) => void; result: SchedResult | null; error: string | null }) {
  const { experiment } = useModuleCtx();
  const publish = useGuide((g) => g.publish);
  const meta = ALGORITHMS.find((a) => a.id === cfg.algorithm)!;
  const [seed, setSeed] = useState(2024);
  const [runKey, setRunKey] = useState(0);
  const [sel, setSel] = useState<number | null>(null);
  const ganttRef = useRef<SVGSVGElement>(null);
  const validation = validateProcesses(cfg.procs, cfg, cfg.algorithm);
  return (
    <div className="space-y-5">
      <Card kicker="Configure" title="Processes & scheduler" actions={<ConfigBar kind="cpu-scheduling" data={cfg} onLoad={setCfg} validate={isConfig} />}>
        <Controls cfg={cfg} setCfg={setCfg} />
        <div className="mt-4">
          <ProcessEditor procs={cfg.procs} onChange={(procs) => setCfg({ ...cfg, procs })} onRandom={() => { const s = newSeed(); setSeed(s); setCfg({ ...cfg, procs: randomProcesses(createRng(s), cfg.procs.length || 5) }); }} showPriority={meta.usesPriority || cfg.algorithm === 'PRIO_P'} showQueue={meta.usesQueue} />
          <p className="mt-2 text-xs text-faint">Last random seed: {seed}. Lower priority number = higher priority. Ties are broken by arrival time, then table order.</p>
        </div>
        {!validation.ok && <div className="mt-3"><ErrorList errors={validation.errors} /></div>}
        <button className="btn-primary mt-4" disabled={!result} onClick={() => { setRunKey((k) => k + 1); experiment('scheduler'); }} data-testid="run-scheduler"><Play size={15} /> Run simulation</button>
      </Card>
      {error && validation.ok && <ErrorList errors={error} />}
      {result && runKey > 0 && (
        <>
          <ConceptTheater
            key={runKey}
            id="scheduler"
            title={`${algorithmName(cfg.algorithm)} — animated execution`}
            subtitle="Processes move from incoming → ready queue → CPU → completed"
            steps={result.trace}
            autoPlay
            baseMs={700}
            onStep={(s) => publish({ facts: { sched_algorithm: algorithmName(cfg.algorithm), sched_running: s.state.running, sched_time: s.time, sched_ready: s.state.ready.join(', '), sched_reason: s.explanation } })}
            render={(s) => <SchedulerStage state={s.state} procs={cfg.procs} algorithmName={algorithmName(cfg.algorithm)} />}
          />
          <Card kicker="Final schedule" title="Gantt chart — click a segment to inspect the decision" actions={<button className="btn-ghost py-1.5" onClick={() => ganttRef.current && svgToPng(ganttRef.current, `gantt-${cfg.algorithm}.png`)}>Export PNG</button>}>
            <GanttChart ref={ganttRef} segments={result.segments} order={cfg.procs.map((p) => p.id)} selected={sel} onSelect={setSel} />
            {sel !== null && result.segments[sel] && (
              <Callout title={`${result.segments[sel].pid} · t=${result.segments[sel].start}–${result.segments[sel].end}`}>{result.segments[sel].reason}</Callout>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

function Analysis({ cfg, result }: { cfg: Config; result: SchedResult | null }) {
  const cmp = useSafe(() => compareAll(cfg.procs, cfg), [cfg]);
  const stress = useStressWorker();
  const [workloads, setWorkloads] = useState(200);
  if (!result) return <Callout tone="warn">Fix the experiment inputs first — analysis uses the same data set.</Callout>;
  const m = result.metrics;
  const n = result.results.length;
  const sumW = result.results.reduce((a, r) => a + r.waiting, 0);
  const sumT = result.results.reduce((a, r) => a + r.turnaround, 0);
  const chart = (cmp.value ?? []).map((r) => ({ name: ALGORITHMS.find((a) => a.id === r.algorithm)!.short, 'Avg WT': +fmt(r.metrics.avgWaiting), 'Avg TAT': +fmt(r.metrics.avgTurnaround), 'Avg RT': +fmt(r.metrics.avgResponse) }));
  const report = async () => downloadPDF(`scheduling-${cfg.algorithm}.pdf`, `CPU Scheduling — ${algorithmName(cfg.algorithm)}`, [
    { heading: 'Configuration', lines: [`Quantum ${cfg.quantum}, context-switch overhead ${cfg.contextSwitch}`, ...cfg.procs.map((p) => `${p.id}: AT ${p.arrival}, BT ${p.burst}, priority ${p.priority}, queue ${p.queue}`)] },
    { heading: 'Gantt chart', lines: [result.segments.map((s) => `${s.pid}[${s.start}-${s.end}]`).join(' ')] },
    { heading: 'Per-process results', table: { columns: ['Process', 'AT', 'BT', 'CT', 'TAT', 'WT', 'RT'], rows: result.results.map((r) => [r.id, r.arrival, r.burst, r.completion, r.turnaround, r.waiting, r.response]) } },
    { heading: 'Metrics', lines: [`Average WT ${fmt(m.avgWaiting)}, average TAT ${fmt(m.avgTurnaround)}, average RT ${fmt(m.avgResponse)}`, `CPU utilisation ${pct(m.cpuUtilization)}, throughput ${fmt(m.throughput, 3)} processes/unit, context switches ${m.contextSwitches}`] },
    ...(cmp.value ? [{ heading: 'Comparison (same data set)', table: { columns: ['Algorithm', 'Avg WT', 'Avg TAT', 'Avg RT', 'CS'], rows: cmp.value.map((r) => [ALGORITHMS.find((a) => a.id === r.algorithm)!.short, fmt(r.metrics.avgWaiting), fmt(r.metrics.avgTurnaround), fmt(r.metrics.avgResponse), r.metrics.contextSwitches]) } }, { heading: 'Conclusions', lines: conclusions(cmp.value) }] : []),
  ]);
  return (
    <div className="space-y-5">
      <Card kicker={algorithmName(cfg.algorithm)} title="Performance metrics" actions={<ExportMenu actions={[
        { label: 'Results as CSV', run: () => downloadCSV(`scheduling-${cfg.algorithm}.csv`, result.results.map((r) => ({ process: r.id, arrival: r.arrival, burst: r.burst, priority: r.priority, completion: r.completion, turnaround: r.turnaround, waiting: r.waiting, response: r.response }))) },
        { label: 'Comparison report as CSV', run: () => cmp.value && downloadCSV('scheduling-comparison.csv', cmp.value.map((r) => ({ algorithm: algorithmName(r.algorithm), avgWaiting: fmt(r.metrics.avgWaiting), avgTurnaround: fmt(r.metrics.avgTurnaround), avgResponse: fmt(r.metrics.avgResponse), cpuUtilization: fmt(r.metrics.cpuUtilization, 4), throughput: fmt(r.metrics.throughput, 4), contextSwitches: r.metrics.contextSwitches }))) },
        { label: 'Experiment report as PDF', run: report },
      ]} />}>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Avg waiting" value={fmt(m.avgWaiting)} tone="accent" />
          <Stat label="Avg turnaround" value={fmt(m.avgTurnaround)} />
          <Stat label="Avg response" value={fmt(m.avgResponse)} />
          <Stat label="CPU utilisation" value={pct(m.cpuUtilization)} tone="ok" />
          <Stat label="Throughput" value={fmt(m.throughput, 3)} hint="processes / unit" />
          <Stat label="Context switches" value={m.contextSwitches} tone="warn" />
        </div>
        <div className="mt-4"><MetricsTable res={result} /></div>
        <div className="mt-4 grid gap-3 rounded-xl border border-line bg-bg2 p-3 text-sm md:grid-cols-2">
          <Formula block tex={`\\overline{WT} = \\frac{${result.results.map((r) => r.waiting).join(' + ')}}{${n}} = \\frac{${sumW}}{${n}} = ${fmt(m.avgWaiting)}`} />
          <Formula block tex={`\\overline{TAT} = \\frac{${result.results.map((r) => r.turnaround).join(' + ')}}{${n}} = \\frac{${sumT}}{${n}} = ${fmt(m.avgTurnaround)}`} />
          <Formula block tex={`U = \\frac{\\text{busy}}{CT_{max} - AT_{min}} = \\frac{${m.busyTime}}{${m.makespan} - ${m.firstArrival}} = ${fmt(m.cpuUtilization * 100, 1)}\\%`} />
          <Formula block tex={`\\text{Throughput} = \\frac{n}{CT_{max} - AT_{min}} = \\frac{${n}}{${m.span}} = ${fmt(m.throughput, 3)}`} />
        </div>
      </Card>
      {cmp.value && (
        <Card kicker="Same data set" title="Compare all nine algorithms">
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chart} margin={{ left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                <Legend />
                <Bar dataKey="Avg WT" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Avg TAT" fill="#A78BFA" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Avg RT" fill="#34D399" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="table-kv font-mono text-xs">
              <thead><tr><th>Algorithm</th><th>Avg WT</th><th>Avg TAT</th><th>Avg RT</th><th>Util.</th><th>CS</th></tr></thead>
              <tbody>{cmp.value.map((r) => <tr key={r.algorithm} className={r.algorithm === cfg.algorithm ? 'bg-accent/10' : ''}><td className="font-sans">{algorithmName(r.algorithm)}</td><td>{fmt(r.metrics.avgWaiting)}</td><td>{fmt(r.metrics.avgTurnaround)}</td><td>{fmt(r.metrics.avgResponse)}</td><td>{pct(r.metrics.cpuUtilization)}</td><td>{r.metrics.contextSwitches}</td></tr>)}</tbody>
            </table>
          </div>
          <div className="mt-4">
            <div className="kicker mb-2">Conclusions from these results</div>
            <ul className="list-disc space-y-1 pl-5 text-sm">{conclusions(cmp.value).map((c) => <li key={c}>{c}</li>)}</ul>
          </div>
        </Card>
      )}
      <Card kicker="Web Worker" title="Workload stress test" actions={<button className="btn-primary" disabled={stress.busy} onClick={() => stress.run({ type: 'sched-stress', seed: 7, workloads, processes: 6, quantum: cfg.quantum, contextSwitch: cfg.contextSwitch })}><Zap size={15} /> {stress.busy ? 'Running…' : 'Run'}</button>}>
        <p className="text-sm text-muted">Runs all nine algorithms on many seeded random 6-process workloads in a background thread, so the interface never freezes. “Wins” counts workloads where an algorithm achieved the lowest average waiting time (ties count for each).</p>
        <div className="mt-3 w-48"><NumberField label="Workloads" value={workloads} min={10} max={2000} onChange={(v) => setWorkloads(Math.max(10, Math.min(2000, v || 10)))} /></div>
        {stress.error && <ErrorList errors={stress.error} />}
        {stress.result && (
          <div className="mt-3 overflow-x-auto">
            <p className="mb-2 text-xs text-faint">{stress.result.workloads} workloads in {fmt(stress.result.ms, 0)} ms (seed 7).</p>
            <table className="table-kv font-mono text-xs">
              <thead><tr><th>Algorithm</th><th>Mean avg WT</th><th>Mean avg TAT</th><th>Mean avg RT</th><th>Mean CS</th><th>Wins</th></tr></thead>
              <tbody>{[...stress.result.rows].sort((a, b) => a.avgWaiting - b.avgWaiting).map((r) => <tr key={r.algorithm}><td className="font-sans">{algorithmName(r.algorithm)}</td><td>{fmt(r.avgWaiting)}</td><td>{fmt(r.avgTurnaround)}</td><td>{fmt(r.avgResponse)}</td><td>{fmt(r.contextSwitches, 1)}</td><td>{r.wins}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Watch({ cfg }: { cfg: Config }) {
  const { complete } = useModuleCtx();
  const demo = useSafe(() => runScheduler('RR', PRESETS[0].cfg.procs, { quantum: 2, contextSwitch: 1 }), []);
  const fcfs = useSafe(() => runScheduler('FCFS', PRESETS[1].cfg.procs, { quantum: 4, contextSwitch: 0 }), []);
  void cfg;
  return (
    <div className="space-y-5">
      {demo.value && <ConceptTheater id="sched-watch-rr" title="Round Robin (q = 2) with context-switch overhead" subtitle="Watch preemption, re-queueing and context switches happen" steps={demo.value.trace} onComplete={() => complete('watch')} render={(s) => <SchedulerStage state={s.state} procs={PRESETS[0].cfg.procs} algorithmName="Round Robin" />} />}
      {fcfs.value && <ConceptTheater id="sched-watch-fcfs" title="The convoy effect under FCFS" subtitle="Two short jobs wait behind one long job" steps={fcfs.value.trace} onComplete={() => complete('watch')} render={(s) => <SchedulerStage state={s.state} procs={PRESETS[1].cfg.procs} algorithmName="FCFS" />} />}
    </div>
  );
}

function Code({ result, cfg }: { result: SchedResult | null; cfg: Config }) {
  const { complete } = useModuleCtx();
  if (!result) return <Callout tone="warn">Fix the experiment inputs to generate an execution trace.</Callout>;
  return (
    <ExecutionStudio
      title={`${algorithmName(cfg.algorithm)} on your process set`}
      steps={result.trace}
      pseudocode={SCHEDULER_PSEUDOCODE}
      c={CODE.scheduling.c}
      python={CODE.scheduling.python}
      lineOf={(s) => (s.line ? SCHED_LINE_MAP[s.line] : undefined)}
      onComplete={() => complete('code')}
      center={(s) => <SchedulerStage state={s.state} procs={cfg.procs} algorithmName={algorithmName(cfg.algorithm)} />}
      calculations={(s) => (
        <div className="space-y-1 font-mono">
          <div>clock = {s.time}</div>
          <div>completed = {s.state.completed.length}/{cfg.procs.length}</div>
          <div>context switches so far = {s.metrics?.contextSwitches ?? 0}</div>
          {s.state.completed.map((id) => { const r = result.results.find((x) => x.id === id)!; return <div key={id}>{id}: TAT={r.completion}−{r.arrival}={r.turnaround}, WT={r.turnaround}−{r.burst}={r.waiting}</div>; })}
        </div>
      )}
    />
  );
}

export default function SchedulingPage() {
  const [cfg, setCfg] = useState<Config>(PRESETS[0].cfg);
  const sim = useSafe(() => runScheduler(cfg.algorithm, cfg.procs, cfg), [cfg]);
  const publish = useGuide((g) => g.publish);
  useEffect(() => { publish({ facts: { sched_algorithm: algorithmName(cfg.algorithm) } }); }, [cfg.algorithm, publish]);
  const memo = useMemo(() => sim, [sim]);
  return (
    <ModuleLayout
      module="scheduling"
      watch={<Watch cfg={cfg} />}
      experiment={<Experiment cfg={cfg} setCfg={setCfg} result={memo.value} error={memo.error} />}
      code={<Code result={memo.value} cfg={cfg} />}
      analyze={<Analysis cfg={cfg} result={memo.value} />}
    />
  );
}


