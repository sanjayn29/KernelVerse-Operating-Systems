import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, NumberField, Segmented, Stat, Toggle } from '@/components/common/ui';
import {
  enumerateInterleavings, PETERSON_CODE, raceProgram, simulateDining, simulatePeterson, simulateProducerConsumer, simulateRace, simulateReadersWriters, STRATEGY_INFO,
  type DiningState, type PCConfig, type PCState, type PetersonState, type PhilosopherStrategy, type RaceState, type RWRequest, type RWState,
} from '@/engines/synchronization';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { newSeed } from '@/utils/random';
import { fmt } from '@/utils/format';
import type { TraceStep } from '@/types/trace';

/* ───────────── Views ───────────── */

function RaceView({ s }: { s: TraceStep<RaceState> }) {
  const last = s.state.lastOp;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <div className={`rounded-2xl border-2 px-6 py-3 text-center transition-all ${last && (last.op === 'read' || last.op === 'write') ? 'border-warn shadow-glow' : 'border-line'}`}>
          <div className="kicker">shared counter</div>
          <div className="font-mono text-3xl font-bold text-accent">{s.state.shared}</div>
        </div>
        <div className={`rounded-xl border px-4 py-2 text-center ${s.state.lockOwner ? 'border-accent2 bg-accent2/10' : 'border-line'}`}>
          <div className="kicker">mutex</div>
          <div className="font-mono text-sm">{s.state.lockOwner ? `held by ${s.state.lockOwner}` : 'free'}</div>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {s.state.threads.map((t) => (
          <div key={t.id} className={`rounded-xl border-2 p-3 transition-all ${last?.thread === t.id ? 'border-accent' : t.blocked ? 'border-err/60' : 'border-line'}`}>
            <div className="flex items-center justify-between"><span className="font-mono font-bold">{t.id}</span>{t.done ? <Badge tone="ok">done</Badge> : t.blocked ? <Badge tone="err">blocked</Badge> : last?.thread === t.id ? <Badge tone="accent">{last.op}</Badge> : <Badge>ready</Badge>}</div>
            <div className="mt-2 text-xs text-muted">register: <span className="font-mono text-fg">{t.reg ?? '—'}</span></div>
            <div className="text-xs text-muted">iteration: <span className="font-mono text-fg">{t.iteration}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PCView({ s }: { s: TraceStep<PCState> }) {
  const st = s.state;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-center gap-2">
        {st.actors.filter((a) => a.kind === 'producer').map((a) => <ActorChip key={a.id} id={a.id} status={a.status} count={a.count} active={s.active?.includes(a.id)} />)}
      </div>
      <div className="flex flex-wrap items-end justify-center gap-1">
        {st.buffer.map((b, i) => (
          <div key={i} className={`relative flex h-14 w-12 items-center justify-center rounded-lg border-2 font-mono text-sm transition-all ${b !== null ? 'border-ok bg-ok/15 text-ok' : 'border-line text-faint'}`}>
            {b !== null ? `#${b}` : '·'}
            <span className="absolute -bottom-5 text-[10px] text-muted">{i === st.inIdx ? 'in' : ''}{i === st.inIdx && i === st.outIdx ? '/' : ''}{i === st.outIdx ? 'out' : ''}</span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2 pt-4">
        {st.actors.filter((a) => a.kind === 'consumer').map((a) => <ActorChip key={a.id} id={a.id} status={a.status} count={a.count} active={s.active?.includes(a.id)} />)}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[st.empty, st.full, st.mutex].map((sem) => (
          <div key={sem.name} className="rounded-xl border border-line bg-card p-2">
            <div className="kicker">{sem.name}</div>
            <div className="font-mono text-lg font-bold">{sem.value}</div>
            <div className="truncate text-[10px] text-muted">queue: {sem.queue.length ? sem.queue.join(', ') : 'empty'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ActorChip({ id, status, count, active }: { id: string; status: string; count: number; active?: boolean }) {
  const tone = status.startsWith('waiting') ? 'border-err text-err' : active ? 'border-accent text-accent shadow-glow' : 'border-line';
  return <div className={`rounded-lg border-2 px-3 py-1.5 text-center text-xs transition-all ${tone}`}><div className="font-mono font-bold">{id}</div><div className="text-[10px] text-muted">{status} · {count} ops</div></div>;
}

function DiningView({ s }: { s: TraceStep<DiningState> }) {
  const n = s.state.philosophers.length;
  const R = 110, cx = 160, cy = 150;
  const pos = (i: number, r: number, off = 0) => ({ x: cx + r * Math.sin(((i + off) * 2 * Math.PI) / n), y: cy - r * Math.cos(((i + off) * 2 * Math.PI) / n) });
  const color = (st: string) => (st === 'eating' ? 'var(--kv-ok)' : st === 'hungry' ? 'var(--kv-warn)' : 'var(--kv-muted)');
  return (
    <div className="flex flex-col items-center gap-3 md:flex-row md:items-start">
      <svg viewBox="0 0 320 300" className="h-auto w-full max-w-sm" role="img" aria-label="Dining philosophers table">
        <circle cx={cx} cy={cy} r="70" fill="var(--kv-card)" stroke={s.state.deadlocked ? 'var(--kv-err)' : 'var(--kv-border)'} strokeWidth={s.state.deadlocked ? 3 : 1.5} />
        <text x={cx} y={cy + 4} textAnchor="middle" fontSize="11" fill={s.state.deadlocked ? 'var(--kv-err)' : 'var(--kv-muted)'}>{s.state.deadlocked ? 'DEADLOCK' : `tick ${s.state.tick}`}</text>
        {s.state.forks.map((holder, f) => {
          const free = pos(f, 52, 0.5);
          const target = holder !== null ? pos(holder, R - 30) : free;
          const p = holder !== null ? { x: (free.x + target.x) / 2, y: (free.y + target.y) / 2 } : free;
          return (
            <g key={f} style={{ transition: 'transform 0.4s' }}>
              <rect x={p.x - 3} y={p.y - 12} width="6" height="24" rx="2" fill={holder !== null ? 'var(--kv-accent)' : 'var(--kv-faint)'} />
              <text x={p.x + 8} y={p.y + 3} fontSize="9" fill="var(--kv-muted)">F{f}</text>
            </g>
          );
        })}
        {s.state.philosophers.map((p) => {
          const q = pos(p.id, R);
          return (
            <g key={p.id}>
              <circle cx={q.x} cy={q.y} r="22" fill="var(--kv-card)" stroke={color(p.state)} strokeWidth="3" />
              <text x={q.x} y={q.y - 2} textAnchor="middle" fontSize="11" fontWeight="700" fill="var(--kv-text)">P{p.id}</text>
              <text x={q.x} y={q.y + 10} textAnchor="middle" fontSize="8" fill={color(p.state)}>{p.state}</text>
            </g>
          );
        })}
      </svg>
      <table className="table-kv font-mono text-xs">
        <thead><tr><th>Phil.</th><th>State</th><th>Holding</th><th>Meals</th><th>Max wait</th></tr></thead>
        <tbody>{s.state.philosophers.map((p) => <tr key={p.id}><td>P{p.id}</td><td style={{ color: color(p.state) }}>{p.state}</td><td>{p.holding.length ? p.holding.map((f) => `F${f}`).join(', ') : '—'}</td><td>{p.meals}</td><td>{p.maxWait}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function PetersonView({ s }: { s: TraceStep<PetersonState> }) {
  const st = s.state;
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={`rounded-xl border-2 p-3 ${st.inCS[i] ? 'border-ok bg-ok/10' : s.active?.includes(`P${i}`) ? 'border-accent' : 'border-line'}`}>
            <div className="mb-2 flex justify-between"><span className="font-mono font-bold">P{i}</span>{st.inCS[i] ? <Badge tone="ok">in critical section</Badge> : st.pc[i] === 2 ? <Badge tone="warn">spinning</Badge> : <Badge>remainder</Badge>}</div>
            <ol className="space-y-0.5 font-mono text-[11px]">
              {PETERSON_CODE.map((l, k) => <li key={k} className={`rounded px-1.5 py-0.5 ${st.pc[i] === k ? 'bg-accent/20 text-accent' : 'text-muted'}`}>{l.replace(/\bi\b/g, String(i)).replace(/\bj\b/g, String(1 - i))}</li>)}
            </ol>
            <div className="mt-2 text-xs text-muted">entries: <span className="font-mono text-fg">{st.entries[i]}</span></div>
          </div>
        ))}
      </div>
      <div className="flex justify-center gap-3 font-mono text-sm">
        <span className="rounded-lg border border-line px-3 py-1">flag[0] = {String(st.flag[0])}</span>
        <span className="rounded-lg border border-line px-3 py-1">flag[1] = {String(st.flag[1])}</span>
        <span className="rounded-lg border border-accent2 px-3 py-1">turn = {st.turn}</span>
      </div>
    </div>
  );
}

function RWView({ s }: { s: TraceStep<RWState> }) {
  const st = s.state;
  const writer = st.active.some((a) => a.kind === 'W');
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-line bg-card p-3"><div className="kicker mb-2">Waiting</div><div className="flex flex-wrap gap-1">{st.waiting.length ? st.waiting.map((w) => <Badge key={w} tone="warn">{w}</Badge>) : <span className="text-xs text-faint">none</span>}</div></div>
      <div className={`rounded-xl border-2 p-3 ${writer ? 'border-err bg-err/10' : st.active.length ? 'border-ok bg-ok/10' : 'border-line'}`}>
        <div className="kicker mb-2">Shared data · {writer ? 'exclusive (writer)' : st.active.length ? `shared (${st.active.length} reader${st.active.length > 1 ? 's' : ''})` : 'idle'}</div>
        <div className="flex flex-wrap gap-1">{st.active.map((a) => <Badge key={a.id} tone={a.kind === 'W' ? 'err' : 'ok'}>{a.id} · {a.left}</Badge>)}</div>
      </div>
      <div className="rounded-xl border border-line bg-card p-3"><div className="kicker mb-2">Done</div><div className="flex flex-wrap gap-1">{st.done.map((d) => <Badge key={d}>{d}</Badge>)}</div></div>
    </div>
  );
}

/* ───────────── Stages ───────────── */

const RACE_PSEUDO = (sync: boolean) => ['repeat N times:', ...raceProgram(sync).map((op) => ({ lock: '    lock(mutex)', read: '    reg ← counter', add: '    reg ← reg + 1', write: '    counter ← reg', unlock: '    unlock(mutex)' })[op])];

function Watch() {
  const { complete } = useModuleCtx();
  // A fixed interleaving that produces the classic lost update: A reads, B reads, A writes, B writes.
  const lost = useMemo(() => simulateRace({ threads: 2, iterations: 1, sync: false, seed: 1, schedule: [0, 1, 0, 1, 0, 1] }), []);
  const safe = useMemo(() => simulateRace({ threads: 2, iterations: 1, sync: true, seed: 1, schedule: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1] }), []);
  const pc = useMemo(() => simulateProducerConsumer({ bufferSize: 4, producers: 2, consumers: 1, producerPeriod: 2, consumerPeriod: 3, ticks: 24 }), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="race-lost" title="A lost update" subtitle={`Two threads run counter++ once each — final value ${lost.finalValue}, expected ${lost.expected}`} steps={lost.trace} onComplete={() => complete('watch')} render={(s) => <RaceView s={s} />} baseMs={1100} />
      <ConceptTheater id="race-mutex" title="The same interleaving with a mutex" subtitle={`lock() forces the second thread to wait — final value ${safe.finalValue}`} steps={safe.trace} onComplete={() => complete('watch')} render={(s) => <RaceView s={s} />} baseMs={900} />
      <ConceptTheater id="pc-watch" title="Bounded buffer with semaphores" subtitle="Producers outpace the consumer until the buffer fills, then wait(empty) blocks them" steps={pc} onComplete={() => complete('watch')} render={(s) => <PCView s={s} />} baseMs={800} />
    </div>
  );
}

function RaceLab() {
  const { experiment } = useModuleCtx();
  const [threads, setThreads] = useState(2);
  const [iterations, setIterations] = useState(3);
  const [sync, setSync] = useState(false);
  const [seed, setSeed] = useState(7);
  const [key, setKey] = useState(0);
  const sim = useSafe(() => simulateRace({ threads, iterations, sync, seed }), [threads, iterations, sync, seed]);
  return (
    <Card kicker="Race condition simulator" title="Shared counter, seeded interleavings">
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Threads" value={threads} min={2} max={4} onChange={setThreads} className="w-24" />
        <NumberField label="Increments each" value={iterations} min={1} max={10} onChange={setIterations} className="w-32" />
        <NumberField label="Seed" value={seed} onChange={setSeed} className="w-28" />
        <button className="btn-ghost" onClick={() => setSeed(newSeed())}>New interleaving</button>
        <Toggle label="Protect with mutex" checked={sync} onChange={setSync} />
        <button className="btn-primary" disabled={!sim.value} onClick={() => { setKey((k) => k + 1); experiment('race'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={sim.error} /></div>
      {key > 0 && sim.value && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Expected" value={sim.value.expected} />
            <Stat label="Final counter" value={sim.value.finalValue} tone={sim.value.lostUpdates ? 'err' : 'ok'} />
            <Stat label="Lost updates" value={sim.value.lostUpdates} tone={sim.value.lostUpdates ? 'err' : 'ok'} />
          </div>
          <ConceptTheater key={key} id="race-lab" title={sync ? 'With mutex' : 'Without synchronization'} steps={sim.value.trace} autoPlay baseMs={500} render={(s) => <RaceView s={s} />} />
          <p className="font-mono text-[11px] text-muted">Schedule: {sim.value.schedule.join(' ')}</p>
        </div>
      )}
    </Card>
  );
}

function PCLab() {
  const { experiment } = useModuleCtx();
  const [cfg, setCfg] = useState<PCConfig>({ bufferSize: 5, producers: 2, consumers: 2, producerPeriod: 2, consumerPeriod: 4, ticks: 40 });
  const [key, setKey] = useState(0);
  const sim = useSafe(() => simulateProducerConsumer(cfg), [cfg]);
  const set = (k: keyof PCConfig) => (n: number) => setCfg({ ...cfg, [k]: n });
  const last = sim.value?.[sim.value.length - 1];
  const blocks = sim.value ? sim.value.filter((s) => s.explanation.includes('blocks')).length : 0;
  return (
    <Card kicker="Producer–consumer simulator" title="Bounded buffer with empty / full / mutex">
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Buffer size" value={cfg.bufferSize} min={1} max={12} onChange={set('bufferSize')} className="w-28" />
        <NumberField label="Producers" value={cfg.producers} min={1} max={4} onChange={set('producers')} className="w-24" />
        <NumberField label="Consumers" value={cfg.consumers} min={1} max={4} onChange={set('consumers')} className="w-24" />
        <NumberField label="Produce every" value={cfg.producerPeriod} min={1} max={10} suffix="ticks" onChange={set('producerPeriod')} className="w-32" />
        <NumberField label="Consume every" value={cfg.consumerPeriod} min={1} max={10} suffix="ticks" onChange={set('consumerPeriod')} className="w-32" />
        <NumberField label="Ticks" value={cfg.ticks} min={1} max={200} onChange={set('ticks')} className="w-24" />
        <button className="btn-primary" disabled={!sim.value} onClick={() => { setKey((k) => k + 1); experiment('producer-consumer'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={sim.error} /></div>
      {key > 0 && sim.value && last && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Produced" value={last.state.produced} />
            <Stat label="Consumed" value={last.state.consumed} />
            <Stat label="Items in buffer" value={last.state.produced - last.state.consumed} tone="accent" />
            <Stat label="Blocking events" value={blocks} tone={blocks ? 'warn' : 'ok'} />
          </div>
          <ConceptTheater key={key} id="pc-lab" title="Producer–consumer run" steps={sim.value} autoPlay baseMs={500} render={(s) => <PCView s={s} />} />
        </div>
      )}
    </Card>
  );
}

function DiningLab() {
  const { experiment } = useModuleCtx();
  const [strategy, setStrategy] = useState<PhilosopherStrategy>('naive');
  const [syncStart, setSyncStart] = useState(true);
  const [ticks, setTicks] = useState(60);
  const [seed, setSeed] = useState(3);
  const [key, setKey] = useState(0);
  const sim = useSafe(() => simulateDining({ strategy, ticks, seed, synchronizedStart: syncStart }), [strategy, ticks, seed, syncStart]);
  const last = sim.value?.[sim.value.length - 1];
  const info = STRATEGY_INFO[strategy];
  return (
    <Card kicker="Dining philosophers" title="Deadlock and how each strategy prevents it" actions={<Segmented label="Strategy" value={strategy} onChange={setStrategy} options={(Object.keys(STRATEGY_INFO) as PhilosopherStrategy[]).map((k) => ({ value: k, label: STRATEGY_INFO[k].name.split(' (')[0] }))} />}>
      <Callout tone={info.breaks ? 'ok' : 'warn'} title={info.name}>{info.how} {info.breaks ? <>Breaks the <b>{info.breaks}</b> condition.</> : 'Breaks no Coffman condition — deadlock is possible.'}</Callout>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <NumberField label="Ticks" value={ticks} min={1} max={300} onChange={setTicks} className="w-24" />
        <NumberField label="Seed" value={seed} onChange={setSeed} className="w-28" />
        <Toggle label="Everyone hungry at t=0" checked={syncStart} onChange={setSyncStart} />
        <button className="btn-primary" disabled={!sim.value} onClick={() => { setKey((k) => k + 1); experiment('philosophers'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={sim.error} /></div>
      {key > 0 && sim.value && last && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Outcome" value={last.state.deadlocked ? 'Deadlock' : 'No deadlock'} tone={last.state.deadlocked ? 'err' : 'ok'} hint={last.state.deadlocked ? `at tick ${last.state.tick}` : `${ticks} ticks simulated`} />
            <Stat label="Total meals" value={last.state.philosophers.reduce((a, p) => a + p.meals, 0)} />
            <Stat label="Longest hunger" value={Math.max(...last.state.philosophers.map((p) => p.maxWait))} hint="ticks — starvation indicator" />
          </div>
          <ConceptTheater key={key} id="dining-lab" title={info.name} steps={sim.value} autoPlay baseMs={500} render={(s) => <DiningView s={s} />} />
        </div>
      )}
    </Card>
  );
}

function Experiment() {
  return <div className="space-y-5"><RaceLab /><PCLab /><DiningLab /></div>;
}

function Code() {
  const { complete, experiment } = useModuleCtx();
  const [which, setWhich] = useState<'peterson' | 'race'>('peterson');
  const [seed, setSeed] = useState(11);
  const pet = useMemo(() => simulatePeterson(40, seed), [seed]);
  const race = useMemo(() => simulateRace({ threads: 2, iterations: 2, sync: true, seed }), [seed]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented label="Program" value={which} onChange={setWhich} options={[{ value: 'peterson', label: "Peterson's algorithm" }, { value: 'race', label: 'Mutex-protected counter' }]} />
        <button className="btn-ghost" onClick={() => { setSeed(newSeed()); experiment('peterson'); }}>New interleaving</button>
        {which === 'peterson' && <Badge tone={pet.violation ? 'err' : 'ok'}>{pet.violation ? 'Mutual exclusion violated' : 'Mutual exclusion held in every step'}</Badge>}
      </div>
      {which === 'peterson'
        ? <ExecutionStudio key={`p${seed}`} title="Peterson's algorithm (two processes)" steps={pet.trace} pseudocode={PETERSON_CODE} c={CODE.sync.c} python={CODE.sync.python} onComplete={() => complete('code')} center={(s) => <PetersonView s={s} />} />
        : <ExecutionStudio key={`r${seed}`} title="counter++ under a mutex" steps={race.trace} pseudocode={RACE_PSEUDO(true)} c={CODE.sync.c} python={CODE.sync.python} onComplete={() => complete('code')} center={(s) => <RaceView s={s} />} />}
    </div>
  );
}

const RW_DEFAULT: RWRequest[] = [
  { id: 'R1', kind: 'R', arrival: 0, duration: 4 },
  { id: 'R2', kind: 'R', arrival: 1, duration: 4 },
  { id: 'W1', kind: 'W', arrival: 2, duration: 3 },
  { id: 'R3', kind: 'R', arrival: 3, duration: 3 },
  { id: 'R4', kind: 'R', arrival: 5, duration: 3 },
  { id: 'W2', kind: 'W', arrival: 6, duration: 2 },
];

function Analyze() {
  const { experiment } = useModuleCtx();
  const inter = useMemo(() => enumerateInterleavings(), []);
  const dist = useMemo(() => [1, 2].map((r) => ({ result: `counter = ${r}`, count: inter.filter((x) => x.result === r).length })), [inter]);
  const [reqs, setReqs] = useState<RWRequest[]>(RW_DEFAULT);
  const [pref, setPref] = useState<'readers' | 'writers'>('readers');
  const rw = useMemo(() => ({ readers: simulateReadersWriters(reqs, 'readers'), writers: simulateReadersWriters(reqs, 'writers') }), [reqs]);
  const waitOf = (finish: Record<string, number>, kind: 'R' | 'W') => {
    const xs = reqs.filter((r) => r.kind === kind).map((r) => finish[r.id] - r.arrival - r.duration);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
  };
  const strategies = useMemo(() => (Object.keys(STRATEGY_INFO) as PhilosopherStrategy[]).map((k) => {
    let deadlocks = 0, meals = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const t = simulateDining({ strategy: k, ticks: 80, seed, synchronizedStart: seed % 2 === 0 });
      const l = t[t.length - 1].state;
      if (l.deadlocked) deadlocks++;
      meals += l.philosophers.reduce((a, p) => a + p.meals, 0);
    }
    return { k, deadlocks, meals: meals / 20 };
  }), []);
  return (
    <div className="space-y-5">
      <Card kicker="Exhaustive analysis" title="Every interleaving of two unsynchronized counter++ operations">
        <div className="grid gap-4 md:grid-cols-[1fr_1.2fr]">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dist}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                <XAxis dataKey="result" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                <Bar dataKey="count" fill="#22D3EE" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div>
            <p className="text-sm text-muted">Each thread does read → add → write (3 steps), so there are C(6,3) = {inter.length} possible orders. Only {inter.filter((x) => x.result === 2).length} of them give the correct result 2 — the ones where one thread finishes before the other reads. That is {fmt((100 * inter.filter((x) => x.result === 2).length) / inter.length)}% correct; the rest lose an update.</p>
            <div className="mt-2 flex max-h-40 flex-wrap gap-1 overflow-y-auto">
              {inter.map((x) => <span key={x.order} className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${x.result === 2 ? 'bg-ok/15 text-ok' : 'bg-err/15 text-err'}`}>{x.order}→{x.result}</span>)}
            </div>
          </div>
        </div>
      </Card>
      <Card kicker="Readers–writers lab" title="Reader preference vs writer preference" actions={<Segmented label="Preference" value={pref} onChange={(p) => { setPref(p); experiment('readers-writers'); }} options={[{ value: 'readers', label: 'Readers first' }, { value: 'writers', label: 'Writers first' }]} />}>
        <div className="mb-3 flex flex-wrap gap-2">
          {reqs.map((r, i) => (
            <div key={r.id} className="flex items-end gap-1 rounded-lg border border-line p-1.5">
              <Badge tone={r.kind === 'W' ? 'err' : 'ok'}>{r.id}</Badge>
              <NumberField label="arrive" value={r.arrival} min={0} max={30} className="w-16" onChange={(n) => setReqs(reqs.map((x, k) => (k === i ? { ...x, arrival: Math.max(0, n) } : x)))} />
              <NumberField label="dur" value={r.duration} min={1} max={10} className="w-14" onChange={(n) => setReqs(reqs.map((x, k) => (k === i ? { ...x, duration: Math.max(1, n) } : x)))} />
            </div>
          ))}
          <button className="btn-ghost text-xs" disabled={reqs.length >= 10} onClick={() => setReqs([...reqs, { id: `R${reqs.filter((r) => r.kind === 'R').length + 1}`, kind: 'R', arrival: 0, duration: 2 }])}>+ Reader</button>
          <button className="btn-ghost text-xs" disabled={reqs.length >= 10} onClick={() => setReqs([...reqs, { id: `W${reqs.filter((r) => r.kind === 'W').length + 1}`, kind: 'W', arrival: 0, duration: 2 }])}>+ Writer</button>
          <button className="btn-ghost text-xs" onClick={() => setReqs(RW_DEFAULT)}>Reset</button>
        </div>
        <ConceptTheater key={`${pref}${JSON.stringify(reqs)}`} id="rw-lab" title={pref === 'readers' ? 'Reader preference' : 'Writer preference'} steps={rw[pref].trace} baseMs={600} render={(s) => <RWView s={s} />} />
        <table className="table-kv mt-3 font-mono text-xs">
          <thead><tr><th>Policy</th><th>Avg reader wait</th><th>Avg writer wait</th><th>All done at</th></tr></thead>
          <tbody>{(['readers', 'writers'] as const).map((p) => <tr key={p}><td>{p} first</td><td>{fmt(waitOf(rw[p].finish, 'R'))}</td><td>{fmt(waitOf(rw[p].finish, 'W'))}</td><td>{Math.max(...Object.values(rw[p].finish))}</td></tr>)}</tbody>
        </table>
        <p className="mt-2 text-sm text-muted">Reader preference keeps readers flowing but a steady stream of readers can starve writers; writer preference bounds writer wait at the cost of readers.</p>
      </Card>
      <Card kicker="Strategy comparison" title="Dining philosophers over 20 seeded runs (80 ticks each)">
        <table className="table-kv font-mono text-xs">
          <thead><tr><th>Strategy</th><th>Runs that deadlocked</th><th>Avg meals per run</th><th>Condition broken</th></tr></thead>
          <tbody>{strategies.map((r) => <tr key={r.k}><td>{STRATEGY_INFO[r.k].name}</td><td className={r.deadlocks ? 'text-err' : 'text-ok'}>{r.deadlocks} / 20</td><td>{fmt(r.meals)}</td><td>{STRATEGY_INFO[r.k].breaks ?? '—'}</td></tr>)}</tbody>
        </table>
      </Card>
    </div>
  );
}

export default function SyncPage() {
  return <ModuleLayout module="synchronization" watch={<Watch />} experiment={<Experiment />} code={<Code />} analyze={<Analyze />} />;
}
