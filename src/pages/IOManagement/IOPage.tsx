import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, NumberField, Segmented, Stat, TextField } from '@/components/common/ui';
import { compareIoMethods, ioTransferTrace, simulateSpooler, type IoMethod, type IoModelInput, type IoTransferState, type PrintJob, type SpoolState } from '@/engines/io';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { fmt } from '@/utils/format';
import type { TraceStep } from '@/types/trace';

const METHOD_LABEL: Record<IoMethod, string> = { pio: 'Programmed I/O', interrupt: 'Interrupt-driven', dma: 'DMA' };
const PSEUDO: Record<IoMethod, string[]> = {
  pio: ['for each byte:', '    while device.status == BUSY: ; // poll', '    memory[i] ← device.data   // CPU copies'],
  interrupt: ['device.start(); run other processes', 'on interrupt:', '    save state; memory[i] ← device.data; restore state'],
  dma: ['dma.program(src=device, dst=buffer, count=N)', 'run other processes  // DMA steals bus cycles', 'on DMA interrupt (once per block): wake the waiting process'],
};

/* ───────────── Views ───────────── */

function TransferView({ s, bytes }: { s: TraceStep<IoTransferState>; bytes: number }) {
  const on = (k: string) => s.active?.includes(k);
  const cpuTone = s.state.cpu === 'user-work' ? 'border-ok text-ok' : s.state.cpu === 'idle' ? 'border-line' : 'border-warn text-warn';
  const box = (k: string, label: string, sub: string, extra = '') => <div className={`rounded-xl border-2 px-3 py-2 text-center transition-all ${on(k) ? 'border-accent shadow-glow' : 'border-line'} ${extra}`}><div className="text-sm font-semibold">{label}</div><div className="text-[10px] text-muted">{sub}</div></div>;
  return (
    <div className="space-y-3">
      <div className="grid items-center gap-2 sm:grid-cols-4">
        <div className={`rounded-xl border-2 px-3 py-2 text-center transition-all ${cpuTone}`}><div className="text-sm font-semibold">CPU</div><div className="text-[10px]">{s.state.cpu}</div></div>
        {box('dma', 'DMA controller', s.state.bus === 'dma' ? 'copying' : 'idle')}
        {box('device', 'Device', s.state.device)}
        {box('memory', 'Memory buffer', `${s.state.transferred}/${bytes} bytes`)}
      </div>
      <div className={`h-2 rounded-full transition-all ${s.state.bus === 'cpu' ? 'bg-warn' : s.state.bus === 'dma' ? 'bg-accent2' : 'bg-line'}`} title="System bus" />
      <div className="flex flex-wrap gap-1">{Array.from({ length: bytes }, (_, i) => <span key={i} className={`h-5 w-5 rounded-sm ${i < s.state.transferred ? 'bg-ok' : 'bg-line'}`} />)}</div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg border border-line p-1">CPU on I/O <b className="block font-mono text-warn">{s.state.cpuIoUnits}</b></div>
        <div className="rounded-lg border border-line p-1">CPU free for work <b className="block font-mono text-ok">{s.state.userUnits}</b></div>
        <div className="rounded-lg border border-line p-1">Interrupts <b className="block font-mono">{s.state.interrupts}</b></div>
      </div>
    </div>
  );
}

function SpoolView({ s }: { s: TraceStep<SpoolState> }) {
  const st = s.state;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-line bg-card p-3"><div className="kicker mb-2">Spool queue (disk) · {st.spoolDisk} pages</div><div className="space-y-1">{st.queue.length ? st.queue.map((j) => <div key={j.id} className="flex justify-between text-xs"><span className="font-mono">{j.id}</span><span className="text-muted">{j.owner} · {j.pages}p{j.priority !== undefined ? ` · pri ${j.priority}` : ''}</span></div>) : <span className="text-xs text-faint">empty</span>}</div></div>
      <div className={`rounded-xl border-2 p-3 ${st.printing ? 'border-accent' : 'border-line'}`}>
        <div className="kicker mb-2">Printer</div>
        {st.printing ? <><div className="font-mono font-bold">{st.printing.job.id}</div><div className="mt-1 h-2 overflow-hidden rounded bg-line"><div className="h-full bg-accent transition-all" style={{ width: `${(100 * st.printing.printed) / st.printing.job.pages}%` }} /></div><div className="mt-1 text-xs text-muted">{st.printing.printed}/{st.printing.job.pages} pages</div></> : <span className="text-xs text-faint">idle</span>}
      </div>
      <div className="rounded-xl border border-line bg-card p-3"><div className="kicker mb-2">Finished</div><div className="flex flex-wrap gap-1">{st.done.map((d) => <Badge key={d.job.id} tone="ok">{d.job.id} @ {d.finished}</Badge>)}</div></div>
    </div>
  );
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const traces = useMemo(() => (['pio', 'interrupt', 'dma'] as IoMethod[]).map((m) => ({ m, t: ioTransferTrace(m, 8, 2, 4) })), []);
  return (
    <div className="space-y-5">
      {traces.map(({ m, t }) => <ConceptTheater key={m} id={`io-${m}`} title={METHOD_LABEL[m]} subtitle="8 bytes, device needs 2 ticks per byte" steps={t} onComplete={() => complete('watch')} render={(s) => <TransferView s={s} bytes={8} />} baseMs={650} />)}
    </div>
  );
}

function TransferLab() {
  const { experiment } = useModuleCtx();
  const [method, setMethod] = useState<IoMethod>('interrupt');
  const [bytes, setBytes] = useState(12);
  const [dev, setDev] = useState(2);
  const [block, setBlock] = useState(4);
  const [key, setKey] = useState(0);
  const tr = useSafe(() => ioTransferTrace(method, bytes, dev, block), [method, bytes, dev, block]);
  const all = useSafe(() => (['pio', 'interrupt', 'dma'] as IoMethod[]).map((m) => { const t = ioTransferTrace(m, bytes, dev, block); return { m, s: t[t.length - 1].state, ticks: t[t.length - 1].time - 1 }; }), [bytes, dev, block]);
  return (
    <Card kicker="Transfer simulator" title="PIO vs interrupts vs DMA" actions={<Segmented label="Method" value={method} onChange={setMethod} options={(['pio', 'interrupt', 'dma'] as IoMethod[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />}>
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Bytes" value={bytes} min={1} max={32} onChange={setBytes} className="w-24" />
        <NumberField label="Device ticks/byte" value={dev} min={1} max={5} onChange={setDev} className="w-36" />
        <NumberField label="DMA block" suffix="bytes" value={block} min={1} max={32} onChange={setBlock} className="w-32" />
        <button className="btn-primary" disabled={!tr.value} onClick={() => { setKey((k) => k + 1); experiment('io-transfer'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={tr.error} /></div>
      {all.value && (
        <table className="table-kv mt-3 font-mono text-xs">
          <thead><tr><th>Method</th><th>Ticks</th><th>CPU on I/O</th><th>CPU free</th><th>Interrupts</th></tr></thead>
          <tbody>{all.value.map((r) => <tr key={r.m} className={r.m === method ? 'bg-accent/10' : ''}><td>{METHOD_LABEL[r.m]}</td><td>{r.ticks}</td><td>{r.s.cpuIoUnits}</td><td>{r.s.userUnits}</td><td>{r.s.interrupts}</td></tr>)}</tbody>
        </table>
      )}
      {key > 0 && tr.value && <div className="mt-4"><ConceptTheater key={key} id="io-lab" title={METHOD_LABEL[method]} steps={tr.value} autoPlay baseMs={450} render={(s) => <TransferView s={s} bytes={bytes} />} /></div>}
    </Card>
  );
}

const DEFAULT_JOBS: PrintJob[] = [
  { id: 'J1', owner: 'alice', pages: 6, submitted: 0, priority: 5 },
  { id: 'J2', owner: 'bob', pages: 2, submitted: 1, priority: 2 },
  { id: 'J3', owner: 'carol', pages: 9, submitted: 2, priority: 5 },
  { id: 'J4', owner: 'dave', pages: 1, submitted: 3, priority: 1 },
];

function SpoolerLab() {
  const { experiment } = useModuleCtx();
  const [jobs, setJobs] = useState<PrintJob[]>(DEFAULT_JOBS);
  const [speed, setSpeed] = useState(2);
  const [policy, setPolicy] = useState<'fifo' | 'priority'>('fifo');
  const [owner, setOwner] = useState('erin');
  const [key, setKey] = useState(0);
  const sim = useSafe(() => simulateSpooler(jobs, speed, policy), [jobs, speed, policy]);
  const both = useSafe(() => (['fifo', 'priority'] as const).map((p) => {
    const t = simulateSpooler(jobs, speed, p);
    const done = t[t.length - 1].state.done;
    const turn = done.map((d) => d.finished - d.job.submitted);
    return { p, avg: turn.reduce((a, b) => a + b, 0) / Math.max(1, turn.length), max: Math.max(0, ...turn), done };
  }), [jobs, speed]);
  const upd = (i: number, patch: Partial<PrintJob>) => setJobs(jobs.map((j, k) => (k === i ? { ...j, ...patch } : j)));
  return (
    <Card kicker="Printer spooling" title="Applications write to disk; a daemon feeds the printer" actions={<Segmented label="Policy" value={policy} onChange={setPolicy} options={[{ value: 'fifo', label: 'FIFO' }, { value: 'priority', label: 'Priority' }]} />}>
      <div className="flex flex-wrap gap-2">
        {jobs.map((j, i) => (
          <div key={j.id} className="flex items-end gap-1 rounded-lg border border-line p-1.5">
            <Badge>{j.id}</Badge>
            <NumberField label="pages" value={j.pages} min={1} max={100} onChange={(n) => upd(i, { pages: n })} className="w-16" />
            <NumberField label="at" value={j.submitted} min={0} max={100} onChange={(n) => upd(i, { submitted: Math.max(0, n) })} className="w-14" />
            <NumberField label="pri" value={j.priority ?? 5} min={0} max={9} onChange={(n) => upd(i, { priority: n })} className="w-14" />
            <button className="btn-ghost px-1.5 py-0.5 text-xs" aria-label={`remove ${j.id}`} onClick={() => setJobs(jobs.filter((_, k) => k !== i))}>×</button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <TextField label="Owner" value={owner} onChange={setOwner} className="w-28" />
        <button className="btn-ghost text-xs" disabled={jobs.length >= 10 || !owner.trim()} onClick={() => setJobs([...jobs, { id: `J${Math.max(0, ...jobs.map((j) => +j.id.slice(1))) + 1}`, owner: owner.trim(), pages: 3, submitted: 0, priority: 5 }])}>+ Job</button>
        <NumberField label="Printer speed" suffix="pages/tick" value={speed} min={1} max={10} onChange={setSpeed} className="w-40" />
        <button className="btn-primary" disabled={!sim.value || !jobs.length} onClick={() => { setKey((k) => k + 1); experiment('spooler'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={sim.error} /></div>
      {both.value && jobs.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          {both.value.map((b) => <Stat key={b.p} label={`${b.p.toUpperCase()} avg turnaround`} value={fmt(b.avg)} hint={`max ${b.max} ticks`} tone={b.p === policy ? 'accent' : 'default'} />)}
        </div>
      )}
      {key > 0 && sim.value && jobs.length > 0 && <div className="mt-4"><ConceptTheater key={key} id="spool-lab" title={`${policy.toUpperCase()} spooler`} steps={sim.value} autoPlay baseMs={600} render={(s) => <SpoolView s={s} />} /></div>}
    </Card>
  );
}

function Experiment() {
  return <div className="space-y-5"><TransferLab /><SpoolerLab /></div>;
}

function Code() {
  const { complete } = useModuleCtx();
  const [method, setMethod] = useState<IoMethod>('pio');
  const trace = useMemo(() => ioTransferTrace(method, 6, 2, 3), [method]);
  const lineOf = (s: TraceStep<IoTransferState>) => {
    if (method === 'pio') return s.state.cpu === 'polling' ? 2 : s.state.cpu === 'copying' ? 3 : 1;
    if (method === 'interrupt') return s.state.cpu === 'handler' ? 3 : 1;
    return s.state.cpu === 'dma-setup' ? 1 : s.decision.includes('interrupt') ? 3 : 2;
  };
  return (
    <div className="space-y-3">
      <Segmented label="Method" value={method} onChange={setMethod} options={(['pio', 'interrupt', 'dma'] as IoMethod[]).map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
      <ExecutionStudio key={method} title={`${METHOD_LABEL[method]} — 6 bytes`} steps={trace} pseudocode={PSEUDO[method]} c={CODE.io.c} python={CODE.io.python} lineOf={lineOf} onComplete={() => complete('code')} center={(s) => <TransferView s={s} bytes={6} />} />
    </div>
  );
}

function Analyze() {
  const [cfg, setCfg] = useState<IoModelInput>({ bytes: 4096, deviceTimePerByte: 2, cpuTimePerByte: 0.1, interruptOverhead: 5, dmaSetup: 20, dmaBlockSize: 512 });
  const set = (k: keyof IoModelInput) => (n: number) => setCfg({ ...cfg, [k]: n });
  const valid = cfg.bytes > 0 && cfg.dmaBlockSize > 0 && cfg.deviceTimePerByte >= 0 && cfg.cpuTimePerByte >= 0 && cfg.interruptOverhead >= 0 && cfg.dmaSetup >= 0;
  const res = valid ? compareIoMethods(cfg) : null;
  return (
    <div className="space-y-5">
      <Card kicker="Analytic model" title="CPU cost of moving a large buffer">
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label="Bytes" value={cfg.bytes} min={1} onChange={set('bytes')} className="w-28" />
          <NumberField label="Device µs/byte" step={0.1} value={cfg.deviceTimePerByte} min={0} onChange={set('deviceTimePerByte')} className="w-32" />
          <NumberField label="CPU µs/byte" step={0.01} value={cfg.cpuTimePerByte} min={0} onChange={set('cpuTimePerByte')} className="w-32" />
          <NumberField label="Interrupt overhead µs" step={0.5} value={cfg.interruptOverhead} min={0} onChange={set('interruptOverhead')} className="w-40" />
          <NumberField label="DMA setup µs" value={cfg.dmaSetup} min={0} onChange={set('dmaSetup')} className="w-32" />
          <NumberField label="DMA block bytes" value={cfg.dmaBlockSize} min={1} onChange={set('dmaBlockSize')} className="w-36" />
        </div>
        {!valid && <div className="mt-3"><ErrorList errors="All values must be non-negative; bytes and block size must be positive." /></div>}
        {res && (
          <>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={res.map((r) => ({ name: r.method, 'CPU busy µs': +fmt(r.cpuBusy), 'CPU free µs': +fmt(r.cpuFree) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="CPU busy µs" stackId="a" fill="#FBBF24" />
                  <Bar dataKey="CPU free µs" stackId="a" fill="#34D399" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <table className="table-kv mt-3 font-mono text-xs">
              <thead><tr><th>Method</th><th>Total time</th><th>CPU busy</th><th>Interrupts</th></tr></thead>
              <tbody>{res.map((r) => <tr key={r.method}><td>{r.method}</td><td>{fmt(r.totalTime)} µs</td><td>{fmt(r.cpuBusy)} µs</td><td>{r.interrupts}</td></tr>)}</tbody>
            </table>
            <Callout tone="info">Model assumptions are stated in the engine: PIO busy-waits the whole transfer; interrupt-driven I/O pays the handler overhead per byte; DMA pays setup plus one interrupt per block. With these inputs DMA leaves the CPU free for {fmt(res[2].cpuFree)} µs versus {fmt(res[1].cpuFree)} µs for interrupts.</Callout>
          </>
        )}
      </Card>
      <Card kicker="Concepts" title="Buffering, caching and spooling">
        <table className="table-kv text-xs">
          <thead><tr><th>Technique</th><th>Problem solved</th><th>Example</th></tr></thead>
          <tbody>
            <tr><td>Buffering</td><td>Speed / size mismatch between producer and consumer</td><td>Double buffering for disk reads while the app processes the previous block</td></tr>
            <tr><td>Caching</td><td>Repeated access to slow storage</td><td>Page cache keeps recently read disk blocks in RAM</td></tr>
            <tr><td>Spooling</td><td>Non-shareable device used by many processes</td><td>Print jobs queued on disk, fed to the printer one at a time</td></tr>
            <tr><td>Device driver</td><td>Hides device-specific registers behind a uniform interface</td><td>read()/write() work the same for disks, USB drives and pipes</td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function IOPage() {
  return <ModuleLayout module="io" watch={<Watch />} experiment={<Experiment />} code={<Code />} analyze={<Analyze />} />;
}
