import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Callout, Card, ErrorList, NumberField, Segmented, Select, Stat, TextField, Toggle } from '@/components/common/ui';
import { ExportMenu } from '@/components/common/ExportMenu';
import { ConfigBar } from '@/components/common/ConfigBar';
import { compareDisk, DISK_ALGORITHMS, runDisk, TEXTBOOK_DISK, validateDisk, type DiskAlgorithm, type DiskInput, type DiskState, type Direction } from '@/engines/disk';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { downloadCSV, downloadPDF } from '@/utils/export';
import { createRng, newSeed, randInt } from '@/utils/random';
import { fmt, parseIntList } from '@/utils/format';
import type { TraceStep } from '@/types/trace';

const name = (a: DiskAlgorithm) => DISK_ALGORITHMS.find((x) => x.id === a)!.name;
const PSEUDO: Record<DiskAlgorithm, string[]> = {
  FCFS: ['head ← start; pending ← requests in arrival order', 'while pending not empty:', '    r ← pending.removeFirst(); service r', '    total += |head − r|; head ← r'],
  SSTF: ['head ← start', 'while pending not empty:', '    r ← pending request closest to head; service r', '    total += |head − r|; head ← r'],
  SCAN: ['head ← start; sweep in current direction', 'while pending not empty:', '    service every request on the way', '    go to the disk end, then reverse'],
  CSCAN: ['head ← start; sweep upward', 'while pending not empty:', '    service every request on the way up', '    at the end jump to cylinder 0 (no service on return)'],
  LOOK: ['head ← start; sweep in current direction', 'while pending not empty:', '    service every request on the way', '    reverse at the last request (not the disk end)'],
  CLOOK: ['head ← start; sweep upward', 'while pending not empty:', '    service every request on the way up', '    jump back to the lowest pending request'],
};

/* ───────────── Views ───────────── */

function SeekChart({ s, input, all }: { s: TraceStep<DiskState>; input: DiskInput; all?: number[] }) {
  const W = 640, H = Math.max(160, (all?.length ?? s.state.path.length) * 22 + 40), pad = 28;
  const x = (c: number) => pad + ((W - 2 * pad) * c) / (input.cylinders - 1);
  const y = (i: number) => 30 + i * 22;
  const path = s.state.path;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Head movement chart">
      <line x1={pad} x2={W - pad} y1={16} y2={16} stroke="var(--kv-border)" />
      {[0, Math.round((input.cylinders - 1) / 4), Math.round((input.cylinders - 1) / 2), Math.round((3 * (input.cylinders - 1)) / 4), input.cylinders - 1].map((c) => <text key={c} x={x(c)} y={11} textAnchor="middle" fontSize="9" fill="var(--kv-muted)">{c}</text>)}
      {input.requests.map((r, i) => <line key={i} x1={x(r)} x2={x(r)} y1={16} y2={H - 6} stroke={s.state.served.includes(r) ? 'var(--kv-ok)' : 'var(--kv-warn)'} strokeDasharray="2 4" opacity="0.4" />)}
      <polyline points={path.map((c, i) => `${x(c)},${y(i)}`).join(' ')} fill="none" stroke="var(--kv-accent)" strokeWidth="2.5" />
      {path.map((c, i) => (
        <g key={i}>
          <circle cx={x(c)} cy={y(i)} r={i === path.length - 1 ? 6 : 3.5} fill={i === path.length - 1 ? 'var(--kv-accent)' : input.requests.includes(c) ? 'var(--kv-ok)' : 'var(--kv-faint)'} />
          <text x={x(c) + 8} y={y(i) + 3} fontSize="9" fill="var(--kv-text)">{c}</text>
        </g>
      ))}
    </svg>
  );
}

function Platter({ s, input }: { s: TraceStep<DiskState>; input: DiskInput }) {
  const R = 90, r0 = 22;
  const rad = (c: number) => r0 + ((R - r0) * c) / (input.cylinders - 1);
  return (
    <svg viewBox="0 0 240 220" className="h-auto w-full max-w-[240px]" role="img" aria-label="Disk platter and arm">
      <circle cx="110" cy="110" r={R + 6} fill="var(--kv-card)" stroke="var(--kv-border)" />
      {input.requests.map((c, i) => <circle key={i} cx="110" cy="110" r={rad(c)} fill="none" stroke={s.state.served.includes(c) ? 'var(--kv-ok)' : 'var(--kv-warn)'} strokeWidth="1" opacity="0.6" />)}
      <circle cx="110" cy="110" r={rad(s.state.head)} fill="none" stroke="var(--kv-accent)" strokeWidth="2.5" style={{ transition: 'r 0.4s' }} />
      <circle cx="110" cy="110" r="8" fill="var(--kv-border)" />
      <g style={{ transition: 'transform 0.4s' }}>
        <line x1="230" y1="200" x2={110 + rad(s.state.head) * 0.7} y2={110 + rad(s.state.head) * 0.7} stroke="var(--kv-muted)" strokeWidth="4" strokeLinecap="round" />
        <circle cx={110 + rad(s.state.head) * 0.7} cy={110 + rad(s.state.head) * 0.7} r="5" fill="var(--kv-accent)" />
      </g>
      <text x="8" y="214" fontSize="10" fill="var(--kv-muted)">head @ {s.state.head} · moved {s.state.movement}</text>
    </svg>
  );
}

function DiskView({ s, input }: { s: TraceStep<DiskState>; input: DiskInput }) {
  return (
    <div className="grid items-start gap-3 md:grid-cols-[240px_1fr]">
      <div className="space-y-2">
        <Platter s={s} input={input} />
        <div className="text-xs text-muted">Pending: <span className="font-mono text-warn">{s.state.pending.join(', ') || 'none'}</span></div>
        <div className="text-xs text-muted">Served: <span className="font-mono text-ok">{s.state.served.join(' → ') || '—'}</span></div>
      </div>
      <SeekChart s={s} input={input} />
    </div>
  );
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const sstf = useMemo(() => runDisk('SSTF', TEXTBOOK_DISK), []);
  const scan = useMemo(() => runDisk('SCAN', TEXTBOOK_DISK), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="disk-sstf" title="SSTF — always the nearest request" subtitle={`Queue 98 183 37 122 14 124 65 67, head 53 · ${sstf.totalMovement} cylinders`} steps={sstf.trace} onComplete={() => complete('watch')} render={(s) => <DiskView s={s} input={TEXTBOOK_DISK} />} baseMs={1000} />
      <ConceptTheater id="disk-scan" title="SCAN — the elevator" subtitle={`Same queue, sweeping up first · ${scan.totalMovement} cylinders`} steps={scan.trace} onComplete={() => complete('watch')} render={(s) => <DiskView s={s} input={TEXTBOOK_DISK} />} baseMs={1000} />
    </div>
  );
}

interface Shared { text: string; setText: (s: string) => void; head: number; setHead: (n: number) => void; cylinders: number; setCylinders: (n: number) => void; direction: Direction; setDirection: (d: Direction) => void; countReturn: boolean; setCountReturn: (b: boolean) => void; algorithm: DiskAlgorithm; setAlgorithm: (a: DiskAlgorithm) => void; input: DiskInput; errors: string[] }

function useInputs(): Shared {
  const [text, setText] = useState(TEXTBOOK_DISK.requests.join(' '));
  const [head, setHead] = useState(TEXTBOOK_DISK.head);
  const [cylinders, setCylinders] = useState(TEXTBOOK_DISK.cylinders);
  const [direction, setDirection] = useState<Direction>('up');
  const [countReturn, setCountReturn] = useState(true);
  const [algorithm, setAlgorithm] = useState<DiskAlgorithm>('SCAN');
  const parsed = useMemo(() => parseIntList(text), [text]);
  const input = useMemo<DiskInput>(() => ({ requests: parsed.values, head, cylinders, direction, countReturn }), [parsed.values, head, cylinders, direction, countReturn]);
  const errors = [...parsed.errors, ...(parsed.errors.length ? [] : validateDisk(input))];
  return { text, setText, head, setHead, cylinders, setCylinders, direction, setDirection, countReturn, setCountReturn, algorithm, setAlgorithm, input, errors };
}

const isDiskInput = (d: unknown): d is DiskInput => { const x = d as DiskInput; return !!x && Array.isArray(x.requests) && typeof x.head === 'number' && typeof x.cylinders === 'number' && (x.direction === 'up' || x.direction === 'down') && validateDisk(x).length === 0; };

function Inputs(p: Shared) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Request queue (cylinders)" value={p.text} onChange={p.setText} className="min-w-[240px] flex-1" />
        <NumberField label="Head" value={p.head} min={0} onChange={p.setHead} className="w-24" />
        <NumberField label="Cylinders" value={p.cylinders} min={10} max={10000} onChange={p.setCylinders} className="w-28" />
        <Select label="Direction" value={p.direction} onChange={p.setDirection} options={[{ value: 'up', label: 'Toward higher' }, { value: 'down', label: 'Toward 0' }]} className="w-36" />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Toggle label="Count C-SCAN/C-LOOK return seek" checked={p.countReturn} onChange={p.setCountReturn} />
        <button className="btn-ghost text-xs" onClick={() => { p.setText(TEXTBOOK_DISK.requests.join(' ')); p.setHead(53); p.setCylinders(200); }}>Textbook queue</button>
        <button className="btn-ghost text-xs" onClick={() => { const rng = createRng(newSeed()); p.setText(Array.from({ length: 10 }, () => randInt(rng, 0, p.cylinders - 1)).join(' ')); p.setHead(randInt(rng, 0, p.cylinders - 1)); }}>Random queue</button>
        <ConfigBar kind="disk" data={p.input} validate={isDiskInput} onLoad={(d) => { p.setText(d.requests.join(' ')); p.setHead(d.head); p.setCylinders(d.cylinders); p.setDirection(d.direction); p.setCountReturn(d.countReturn ?? true); }} />
      </div>
      <ErrorList errors={p.errors} />
    </div>
  );
}

function Experiment(p: Shared) {
  const { experiment } = useModuleCtx();
  const [key, setKey] = useState(0);
  const res = useSafe(() => runDisk(p.algorithm, p.input), [p.algorithm, p.input]);
  return (
    <Card kicker="Mechanical disk simulator" title="Watch the head move" actions={<Segmented label="Algorithm" value={p.algorithm} onChange={p.setAlgorithm} options={DISK_ALGORITHMS.map((a) => ({ value: a.id, label: a.id === 'CSCAN' ? 'C-SCAN' : a.id === 'CLOOK' ? 'C-LOOK' : a.id }))} />}>
      <Inputs {...p} />
      <div className="mt-3"><button className="btn-primary" disabled={!!p.errors.length || !res.value} onClick={() => { setKey((k) => k + 1); experiment('disk-sim'); }}>Run {name(p.algorithm)}</button></div>
      {key > 0 && res.value && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Total head movement" value={`${res.value.totalMovement} cyl`} tone="accent" />
            <Stat label="Average per request" value={fmt(res.value.averageMovement)} />
            <Stat label="Service order" value={<span className="font-mono text-sm">{res.value.order.join(' → ')}</span>} />
          </div>
          <ConceptTheater key={key} id="disk-lab" title={name(p.algorithm)} steps={res.value.trace} autoPlay baseMs={800} render={(s) => <DiskView s={s} input={p.input} />} />
        </div>
      )}
    </Card>
  );
}

function Code(p: Shared) {
  const { complete } = useModuleCtx();
  const res = useSafe(() => runDisk(p.algorithm, p.input), [p.algorithm, p.input]);
  return (
    <div className="space-y-3">
      <Segmented label="Algorithm" value={p.algorithm} onChange={p.setAlgorithm} options={DISK_ALGORITHMS.map((a) => ({ value: a.id, label: a.id }))} />
      {res.value ? <ExecutionStudio key={p.algorithm} title={name(p.algorithm)} steps={res.value.trace} pseudocode={PSEUDO[p.algorithm]} c={CODE.disk.c} python={CODE.disk.python} onComplete={() => complete('code')} center={(s) => <SeekChart s={s} input={p.input} />} /> : <ErrorList errors={res.error ?? p.errors} />}
    </div>
  );
}

function Analyze(p: Shared) {
  const { experiment } = useModuleCtx();
  const cmp = useSafe(() => compareDisk(p.input), [p.input]);
  const [msPerCyl, setMsPerCyl] = useState(0.05);
  const [settle, setSettle] = useState(2);
  const [rpm, setRpm] = useState(7200);
  const [ssd, setSsd] = useState(0.1);
  const rotational = 60000 / rpm / 2;
  const rows = cmp.value?.map((r) => {
    // Fairness: how many positions later than its arrival each request was served.
    const delays = p.input.requests.map((c, i) => r.order.indexOf(c) - i);
    return { ...r, maxDelay: Math.max(0, ...delays), hddMs: r.totalMovement * msPerCyl + p.input.requests.length * (settle + rotational), ssdMs: p.input.requests.length * ssd };
  });
  const best = rows ? [...rows].sort((a, b) => a.totalMovement - b.totalMovement)[0] : null;
  const exportPdf = () => rows && downloadPDF('disk-scheduling-report.pdf', 'Disk Scheduling Comparison', [
    { heading: 'Input', lines: [`Queue: ${p.input.requests.join(', ')}`, `Head: ${p.input.head}   Cylinders: ${p.input.cylinders}   Direction: ${p.input.direction}   Return seek counted: ${p.input.countReturn ? 'yes' : 'no'}`] },
    { heading: 'Results', table: { columns: ['Algorithm', 'Total', 'Average', 'Order'], rows: rows.map((r) => [name(r.algorithm), r.totalMovement, fmt(r.averageMovement), r.order.join(' > ')]) } },
    { heading: 'Conclusion', lines: best ? [`Lowest total movement: ${name(best.algorithm)} (${best.totalMovement} cylinders).`] : [] },
  ]);
  return (
    <div className="space-y-5">
      <Card kicker="Six-algorithm comparison" title="Total head movement on your queue" actions={rows && <ExportMenu actions={[{ label: 'CSV', run: () => downloadCSV('disk-comparison.csv', rows.map((r) => ({ Algorithm: name(r.algorithm), 'Total movement': r.totalMovement, 'Average movement': fmt(r.averageMovement), Order: r.order.join(' ') }))) }, { label: 'PDF report', run: exportPdf }]} />}>
        <Inputs {...p} />
        <ErrorList errors={cmp.error && !p.errors.length ? cmp.error : null} />
        {rows && best && (
          <>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.map((r) => ({ name: r.algorithm, movement: r.totalMovement }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Bar dataKey="movement" radius={[6, 6, 0, 0]}>{rows.map((r) => <Cell key={r.algorithm} fill={r.algorithm === best.algorithm ? '#34D399' : '#22D3EE'} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="table-kv mt-3 font-mono text-xs">
              <thead><tr><th>Algorithm</th><th>Total</th><th>Average</th><th>Max positions delayed</th><th>Order</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.algorithm}><td>{name(r.algorithm)}</td><td>{r.totalMovement}</td><td>{fmt(r.averageMovement)}</td><td>{r.maxDelay}</td><td className="whitespace-normal">{r.order.join(' → ')}</td></tr>)}</tbody>
            </table>
            <Callout tone="info">Lowest movement here: <b>{name(best.algorithm)}</b> ({best.totalMovement} cylinders). "Max positions delayed" measures fairness: how many places later than its arrival a request was served — SSTF can push far requests back (starvation risk); FCFS is perfectly fair but usually moves the most.</Callout>
            <button className="btn-ghost text-xs" onClick={() => experiment('disk-compare')}>Record this comparison</button>
          </>
        )}
      </Card>
      <Card kicker="HDD vs SSD" title="Why scheduling matters less on flash">
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label="Seek per cylinder" suffix="ms" step={0.01} value={msPerCyl} min={0} onChange={setMsPerCyl} className="w-36" />
          <NumberField label="Settle time" suffix="ms" step={0.1} value={settle} min={0} onChange={setSettle} className="w-32" />
          <NumberField label="Spindle" suffix="RPM" value={rpm} min={1000} max={20000} onChange={setRpm} className="w-32" />
          <NumberField label="SSD access" suffix="ms" step={0.01} value={ssd} min={0} onChange={setSsd} className="w-32" />
        </div>
        <p className="mt-2 text-xs text-muted">Model (your parameters, not measured hardware): HDD time = movement × seek/cyl + requests × (settle + average rotational latency {fmt(rotational)} ms). SSD time = requests × access time — there is no head, so order does not matter.</p>
        {rows && (
          <table className="table-kv mt-3 font-mono text-xs">
            <thead><tr><th>Algorithm</th><th>HDD estimate</th><th>SSD estimate</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.algorithm}><td>{name(r.algorithm)}</td><td>{fmt(r.hddMs)} ms</td><td>{fmt(r.ssdMs)} ms</td></tr>)}</tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

export default function DiskPage() {
  const p = useInputs();
  return <ModuleLayout module="disk" watch={<Watch />} experiment={<Experiment {...p} />} code={<Code {...p} />} analyze={<Analyze {...p} />} />;
}
