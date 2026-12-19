import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, NumberField, Segmented, Select, Stat, TextField } from '@/components/common/ui';
import { Formula } from '@/components/common/Formula';
import {
  allocate, compact, createMemory, deallocate, FIT_INFO, isPowerOfTwo, memoryStats, runAllocationSequence, translatePaging, translateSegment, validateSegments,
  type AllocRequest, type FitStrategy, type MemoryState, type PageTableEntry, type Segment,
} from '@/engines/memory';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { colorFor } from '@/utils/colors';
import { createRng, newSeed, randInt } from '@/utils/random';
import { fmt, pct } from '@/utils/format';

const STRATS: FitStrategy[] = ['first', 'best', 'worst', 'next'];
const PSEUDO = ['memory ← one free hole of TOTAL KB', 'for each request:', '    if alloc(p, size): choose a hole by the fit rule; split it', '        if no hole is large enough → request fails (wait)', '    if free(p): mark p\'s block free; merge with neighbouring holes'];

/* ───────────── Memory bar ───────────── */

function MemoryBar({ m, highlight, failed }: { m: MemoryState; highlight?: string[]; failed?: string[] }) {
  const order = [...new Set(m.blocks.filter((b) => b.pid).map((b) => b.pid!))].sort();
  return (
    <div className="space-y-2">
      <div className="flex h-20 w-full overflow-hidden rounded-xl border border-line" role="img" aria-label="Memory layout">
        {m.blocks.map((b) => {
          const w = (100 * b.size) / m.total;
          const hi = b.pid && highlight?.includes(b.pid);
          return (
            <div key={`${b.start}-${b.pid ?? 'h'}`} title={`${b.pid ?? 'hole'} · ${b.size} KB @ ${b.start}`} className={`relative flex flex-col items-center justify-center border-r border-bg text-[10px] transition-all duration-500 ${hi ? 'ring-2 ring-inset ring-white' : ''}`} style={{ width: `${w}%`, background: b.pid ? colorFor(b.pid, order) : 'repeating-linear-gradient(45deg, transparent, transparent 6px, var(--kv-border) 6px, var(--kv-border) 7px)' }}>
              {b.pid && b.used !== undefined && b.used < b.size && <div className="absolute right-0 top-0 h-full bg-err/50" style={{ width: `${(100 * (b.size - b.used)) / b.size}%` }} title={`internal fragmentation ${b.size - b.used} KB`} />}
              {w > 5 && <span className={`relative font-mono font-bold ${b.pid ? 'text-[#06101c]' : 'text-muted'}`}>{b.pid ?? 'free'}</span>}
              {w > 5 && <span className={`relative font-mono ${b.pid ? 'text-[#06101c]/80' : 'text-faint'}`}>{b.used !== undefined && b.pid ? `${b.used}/${b.size}` : b.size}</span>}
            </div>
          );
        })}
      </div>
      <div className="flex justify-between font-mono text-[10px] text-faint"><span>0</span><span>{m.total} KB</span></div>
      {failed && failed.length > 0 && <div className="text-xs text-err">Could not place: {failed.join(', ')}</div>}
    </div>
  );
}

function StatsRow({ m }: { m: MemoryState }) {
  const s = memoryStats(m);
  return (
    <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Stat label="Used" value={`${s.used} KB`} />
      <Stat label="Free" value={`${s.free} KB`} />
      <Stat label="Holes" value={s.holes} />
      <Stat label="Largest hole" value={`${s.largestHole} KB`} />
      <Stat label="Utilization" value={pct(s.utilization)} tone="accent" />
      {m.mode === 'fixed' ? <Stat label="Internal frag." value={`${s.internalFragmentation} KB`} tone={s.internalFragmentation ? 'warn' : 'ok'} /> : <Stat label="External frag." value={pct(s.externalFragmentation)} tone={s.externalFragmentation > 0.3 ? 'warn' : 'default'} hint="1 − largest/free" />}
    </div>
  );
}

/* ───────────── Sequences ───────────── */

const CLASSIC: AllocRequest[] = [
  { op: 'alloc', pid: 'A', size: 200 }, { op: 'alloc', pid: 'B', size: 150 }, { op: 'alloc', pid: 'C', size: 300 }, { op: 'alloc', pid: 'D', size: 100 },
  { op: 'free', pid: 'B' }, { op: 'free', pid: 'D' }, { op: 'alloc', pid: 'E', size: 120 }, { op: 'alloc', pid: 'F', size: 90 }, { op: 'alloc', pid: 'G', size: 260 },
];

const seqToText = (r: AllocRequest[]) => r.map((x) => (x.op === 'alloc' ? `${x.pid}:${x.size}` : `-${x.pid}`)).join(' ');
function parseSeq(text: string): { reqs: AllocRequest[]; errors: string[] } {
  const reqs: AllocRequest[] = [];
  const errors: string[] = [];
  for (const tok of text.trim().split(/[\s,]+/).filter(Boolean)) {
    const f = /^-([A-Za-z]\w{0,5})$/.exec(tok);
    const a = /^([A-Za-z]\w{0,5}):(\d+)$/.exec(tok);
    if (f) reqs.push({ op: 'free', pid: f[1] });
    else if (a && +a[2] > 0) reqs.push({ op: 'alloc', pid: a[1], size: +a[2] });
    else errors.push(`"${tok}" is not valid — use NAME:SIZE to allocate or -NAME to free.`);
  }
  if (!reqs.length && !errors.length) errors.push('Enter at least one request.');
  if (reqs.length > 40) errors.push('At most 40 requests.');
  return { reqs, errors };
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const ff = useMemo(() => runAllocationSequence(1000, CLASSIC, 'first'), []);
  const bf = useMemo(() => runAllocationSequence(1000, CLASSIC, 'best'), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="mem-first" title="First Fit" subtitle={`${seqToText(CLASSIC)} in 1000 KB`} steps={ff} onComplete={() => complete('watch')} render={(s) => <div className="space-y-3"><MemoryBar m={s.state} highlight={s.active} failed={s.state.failed} /><StatsRow m={s.state} /></div>} baseMs={1300} />
      <ConceptTheater id="mem-best" title="Best Fit on the same requests" subtitle="Compare which holes get chosen and whether G fits" steps={bf} onComplete={() => complete('watch')} render={(s) => <div className="space-y-3"><MemoryBar m={s.state} highlight={s.active} failed={s.state.failed} /><StatsRow m={s.state} /></div>} baseMs={1300} />
    </div>
  );
}

function AllocationStudio() {
  const { experiment } = useModuleCtx();
  const [mode, setMode] = useState<'variable' | 'fixed'>('variable');
  const [total, setTotal] = useState(1000);
  const [partText, setPartText] = useState('100 200 300 150 250');
  const [strategy, setStrategy] = useState<FitStrategy>('first');
  const [mem, setMem] = useState<MemoryState>(() => createMemory(1000));
  const [pid, setPid] = useState('P1');
  const [size, setSize] = useState(180);
  const [log, setLog] = useState<{ text: string; tone: 'ok' | 'err' | 'info' }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [hi, setHi] = useState<string[]>([]);
  const push = (text: string, tone: 'ok' | 'err' | 'info') => setLog((l) => [{ text, tone }, ...l].slice(0, 30));
  const reset = () => {
    try {
      const parts = partText.trim().split(/[\s,]+/).map(Number);
      const m = mode === 'fixed' ? createMemory(parts.reduce((a, b) => a + b, 0), 'fixed', parts) : createMemory(total);
      setMem(m); setLog([]); setError(null); setHi([]);
      if (mode === 'fixed') setTotal(m.total);
    } catch (e) { setError((e as Error).message); }
  };
  const doAlloc = () => {
    if (!/^[A-Za-z]\w{0,5}$/.test(pid)) { setError('Process name: 1–6 letters/digits starting with a letter.'); return; }
    setError(null);
    const out = allocate(mem, pid, size, strategy);
    if (out.ok) { setMem(out.state); setHi([pid]); push(`${pid} (${size} KB): ${out.reason}`, 'ok'); const n = +(pid.match(/\d+$/)?.[0] ?? 0); setPid(`${pid.replace(/\d+$/, '')}${n + 1}`); }
    else push(`${pid} (${size} KB) failed: ${out.reason}`, 'err');
    experiment('allocation');
  };
  const procs = mem.blocks.filter((b) => b.pid).map((b) => b.pid!);
  return (
    <Card kicker="Memory allocation studio" title="Allocate, free and compact" actions={<Segmented label="Partitioning" value={mode} onChange={setMode} options={[{ value: 'variable', label: 'Variable' }, { value: 'fixed', label: 'Fixed' }]} />}>
      <div className="flex flex-wrap items-end gap-3">
        {mode === 'variable' ? <NumberField label="Total memory" suffix="KB" value={total} min={16} max={4096} onChange={setTotal} className="w-36" /> : <TextField label="Partition sizes (KB)" value={partText} onChange={setPartText} className="w-60" />}
        <button className="btn-ghost" onClick={reset}>Apply & reset</button>
        <Select label="Strategy" value={strategy} onChange={setStrategy} options={STRATS.map((s) => ({ value: s, label: FIT_INFO[s].name }))} className="w-36" />
      </div>
      <p className="mt-2 text-xs text-muted">{FIT_INFO[strategy].rule}</p>
      <div className="mt-3"><MemoryBar m={mem} highlight={hi} /></div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <TextField label="Process" value={pid} onChange={setPid} className="w-24" />
        <NumberField label="Size" suffix="KB" value={size} min={1} max={4096} onChange={setSize} className="w-32" />
        <button className="btn-primary" onClick={doAlloc}>Allocate</button>
        <button className="btn-ghost" disabled={mode === 'fixed' || !procs.length} onClick={() => { const r = compact(mem); setMem(r.state); setHi(r.moved); push(r.moved.length ? `Compaction relocated ${r.moved.join(', ')}; all free space is now one hole.` : 'Memory is already compact.', 'info'); experiment('allocation'); }}>Compact</button>
        <button className="btn-ghost" onClick={reset}>Clear</button>
      </div>
      {procs.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{procs.map((p) => <button key={p} className="btn-ghost px-2 py-1 text-xs" onClick={() => { const r = deallocate(mem, p); setMem(r.state); setHi([]); push(`${p} freed ${r.freed} KB${mode === 'variable' ? '; adjacent holes merged' : ''}.`, 'info'); }}>Free {p}</button>)}</div>}
      <div className="mt-3"><ErrorList errors={error} /></div>
      <div className="mt-3"><StatsRow m={mem} /></div>
      {log.length > 0 && <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto text-xs">{log.map((l, i) => <li key={i} className={l.tone === 'err' ? 'text-err' : l.tone === 'ok' ? 'text-fg' : 'text-muted'}>• {l.text}</li>)}</ul>}
    </Card>
  );
}

function PagingTranslator() {
  const { experiment } = useModuleCtx();
  const [pageSize, setPageSize] = useState(1024);
  const [table, setTable] = useState<PageTableEntry[]>([{ frame: 5, valid: true }, { frame: 2, valid: true }, { frame: null, valid: false }, { frame: 7, valid: true }]);
  const [logical, setLogical] = useState(3500);
  const res = useSafe(() => translatePaging(logical, pageSize, table), [logical, pageSize, table]);
  const bits = isPowerOfTwo(pageSize) ? Math.log2(pageSize) : 0;
  return (
    <Card kicker="Paging translator" title="Logical → physical address">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="Page size" value={String(pageSize)} onChange={(v) => setPageSize(+v)} options={[256, 512, 1024, 2048, 4096].map((n) => ({ value: String(n), label: `${n} B` }))} className="w-28" />
        <NumberField label="Logical address" value={logical} min={0} onChange={(n) => { setLogical(n); experiment('paging'); }} className="w-40" />
        <button className="btn-ghost text-xs" disabled={table.length >= 16} onClick={() => setTable([...table, { frame: table.length + 3, valid: true }])}>+ Page</button>
        <button className="btn-ghost text-xs" disabled={table.length <= 1} onClick={() => setTable(table.slice(0, -1))}>− Page</button>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-[auto_1fr]">
        <table className="table-kv text-center font-mono text-xs">
          <thead><tr><th>Page</th><th>Frame</th><th>Valid</th></tr></thead>
          <tbody>{table.map((e, i) => (
            <tr key={i} className={res.value?.page === i ? 'bg-accent/15' : ''}>
              <td>{i}</td>
              <td><input aria-label={`frame for page ${i}`} type="number" min={0} className="input w-14 px-1 py-0.5 text-center text-xs" value={e.frame ?? ''} disabled={!e.valid} onChange={(ev) => setTable(table.map((x, k) => (k === i ? { ...x, frame: Math.max(0, Math.floor(+ev.target.value || 0)) } : x)))} /></td>
              <td><input aria-label={`valid bit for page ${i}`} type="checkbox" checked={e.valid} onChange={(ev) => setTable(table.map((x, k) => (k === i ? { valid: ev.target.checked, frame: ev.target.checked ? x.frame ?? i : null } : x)))} /></td>
            </tr>
          ))}</tbody>
        </table>
        <div className="space-y-3">
          <ErrorList errors={res.error} />
          {res.value && (
            <>
              <div className="flex flex-wrap items-center gap-2 font-mono text-sm">
                <span className="rounded-lg border border-line px-3 py-2">logical {logical}</span>→
                <span className="rounded-lg border border-accent px-3 py-2">p = {res.value.page}</span>
                <span className="rounded-lg border border-accent2 px-3 py-2">d = {res.value.offset}</span>→
                <span className={`rounded-lg border-2 px-3 py-2 ${res.value.ok ? 'border-ok text-ok' : 'border-err text-err'}`}>{res.value.ok ? `physical ${res.value.physical}` : res.value.error}</span>
              </div>
              <p className="font-mono text-[11px] text-muted">binary: {(logical >> bits).toString(2)}<span className="text-accent2">{bits ? (logical % pageSize).toString(2).padStart(bits, '0') : ''}</span> (page bits | <span className="text-accent2">{bits} offset bits</span>)</p>
              <ol className="list-decimal space-y-1 pl-5 text-sm">{res.value.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
              <Formula tex="\text{physical} = f \times \text{page size} + d" />
            </>
          )}
        </div>
      </div>
    </Card>
  );
}

function SegmentationSim() {
  const { experiment } = useModuleCtx();
  const [table, setTable] = useState<Segment[]>([{ name: 'code', base: 1400, limit: 1000 }, { name: 'stack', base: 6300, limit: 400 }, { name: 'heap', base: 4300, limit: 400 }, { name: 'data', base: 3200, limit: 1100 }]);
  const [seg, setSeg] = useState(2);
  const [off, setOff] = useState(53);
  const MEM = 8192;
  const errs = validateSegments(table, MEM);
  const res = translateSegment(table, seg, off);
  return (
    <Card kicker="Segmentation simulator" title="Segment table, limits and protection">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <table className="table-kv text-center font-mono text-xs">
            <thead><tr><th>#</th><th>Name</th><th>Base</th><th>Limit</th></tr></thead>
            <tbody>{table.map((s, i) => (
              <tr key={i} className={seg === i ? 'bg-accent/15' : ''}>
                <td>{i}</td><td>{s.name}</td>
                {(['base', 'limit'] as const).map((k) => <td key={k}><input aria-label={`${k} of segment ${i}`} type="number" min={0} className="input w-20 px-1 py-0.5 text-center text-xs" value={s[k]} onChange={(e) => setTable(table.map((x, j) => (j === i ? { ...x, [k]: Math.max(0, Math.floor(+e.target.value || 0)) } : x)))} /></td>)}
              </tr>
            ))}</tbody>
          </table>
          <div className="mt-2"><ErrorList errors={errs} /></div>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <NumberField label="Segment" value={seg} min={0} max={table.length - 1} onChange={(n) => { setSeg(n); experiment('segmentation'); }} className="w-24" />
            <NumberField label="Offset" value={off} min={0} onChange={(n) => { setOff(n); experiment('segmentation'); }} className="w-28" />
          </div>
          <div className="mt-3 space-y-1 text-sm">{res.steps.map((s, i) => <p key={i}>{s}</p>)}</div>
          <div className="mt-2"><Badge tone={res.ok ? 'ok' : 'err'}>{res.ok ? `physical ${res.physical}` : 'trap'}</Badge></div>
        </div>
        <svg viewBox={`0 0 200 ${MEM / 20 + 20}`} className="h-80 w-full" role="img" aria-label="Physical memory with segments">
          <rect x="40" y="0" width="120" height={MEM / 20} fill="var(--kv-card)" stroke="var(--kv-border)" />
          {table.map((s, i) => (
            <g key={i}>
              <rect x="40" y={s.base / 20} width="120" height={Math.max(2, s.limit / 20)} fill={colorFor(s.name, table.map((t) => t.name))} opacity={seg === i ? 1 : 0.6} />
              <text x="100" y={s.base / 20 + Math.max(10, s.limit / 40)} textAnchor="middle" fontSize="10" fill="#06101c">{s.name}</text>
              <text x="36" y={s.base / 20 + 4} textAnchor="end" fontSize="8" fill="var(--kv-muted)">{s.base}</text>
            </g>
          ))}
          {res.ok && res.physical !== null && <g><line x1="30" x2="170" y1={res.physical / 20} y2={res.physical / 20} stroke="var(--kv-err)" strokeWidth="2" /><text x="172" y={res.physical / 20 + 3} fontSize="8" fill="var(--kv-err)">{res.physical}</text></g>}
          <text x="36" y={MEM / 20} textAnchor="end" fontSize="8" fill="var(--kv-muted)">{MEM}</text>
        </svg>
      </div>
    </Card>
  );
}

function Experiment() {
  return <div className="space-y-5"><AllocationStudio /><PagingTranslator /><SegmentationSim /></div>;
}

function Code({ seq, strategy, setStrategy }: { seq: AllocRequest[]; strategy: FitStrategy; setStrategy: (s: FitStrategy) => void }) {
  const { complete } = useModuleCtx();
  const trace = useSafe(() => runAllocationSequence(1000, seq, strategy), [seq, strategy]);
  return (
    <div className="space-y-3">
      <Segmented label="Strategy" value={strategy} onChange={setStrategy} options={STRATS.map((s) => ({ value: s, label: FIT_INFO[s].name }))} />
      {trace.value ? <ExecutionStudio key={strategy} title={`${FIT_INFO[strategy].name} on the request sequence`} steps={trace.value} pseudocode={PSEUDO} c={CODE.memory.c} python={CODE.memory.python} onComplete={() => complete('code')} center={(s) => <MemoryBar m={s.state} highlight={s.active} failed={s.state.failed} />} /> : <ErrorList errors={trace.error} />}
    </div>
  );
}

function Analyze({ text, setText }: { text: string; setText: (s: string) => void }) {
  const { experiment } = useModuleCtx();
  const [total, setTotal] = useState(1000);
  const parsed = useMemo(() => parseSeq(text), [text]);
  const rows = useMemo(() => {
    if (parsed.errors.length || total < 16 || total > 4096) return null;
    return STRATS.map((s) => {
      const t = runAllocationSequence(total, parsed.reqs, s);
      const last = t[t.length - 1].state;
      const st = memoryStats(last);
      return { s, name: FIT_INFO[s].name, failed: last.failed.length, failedList: last.failed.join(', '), holes: st.holes, largest: st.largestHole, ext: st.externalFragmentation, util: st.utilization };
    });
  }, [parsed.reqs, parsed.errors.length, total]);
  const [stressSeed, setStressSeed] = useState(42);
  const stress = useMemo(() => {
    const out = Object.fromEntries(STRATS.map((s) => [s, { placed: 0, total: 0, ext: 0 }])) as Record<FitStrategy, { placed: number; total: number; ext: number }>;
    const RUNS = 40;
    for (let r = 0; r < RUNS; r++) {
      const rng = createRng(stressSeed + r);
      const reqs: AllocRequest[] = [];
      const live: string[] = [];
      for (let i = 0; i < 30; i++) {
        if (live.length && rng() < 0.35) { const k = randInt(rng, 0, live.length - 1); reqs.push({ op: 'free', pid: live[k] }); live.splice(k, 1); }
        else { const id = `Q${i}`; reqs.push({ op: 'alloc', pid: id, size: randInt(rng, 20, 220) }); live.push(id); }
      }
      for (const s of STRATS) {
        const t = runAllocationSequence(1000, reqs, s);
        const last = t[t.length - 1].state;
        const allocs = reqs.filter((q) => q.op === 'alloc').length;
        out[s].total += allocs; out[s].placed += allocs - last.failed.length; out[s].ext += memoryStats(last).externalFragmentation / RUNS;
      }
    }
    return STRATS.map((s) => ({ name: FIT_INFO[s].name, 'success %': +fmt((100 * out[s].placed) / out[s].total), 'ext. frag %': +fmt(100 * out[s].ext) }));
  }, [stressSeed]);
  const best = rows ? [...rows].sort((a, b) => a.failed - b.failed || a.ext - b.ext)[0] : null;
  return (
    <div className="space-y-5">
      <Card kicker="Fit strategy comparison" title="Same request sequence, four strategies">
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="Requests (NAME:SIZE to allocate, -NAME to free)" value={text} onChange={setText} className="min-w-[280px] flex-1" />
          <NumberField label="Memory" suffix="KB" value={total} min={16} max={4096} onChange={setTotal} className="w-32" />
          <button className="btn-ghost" onClick={() => setText(seqToText(CLASSIC))}>Classic</button>
          <button className="btn-primary" disabled={!rows} onClick={() => experiment('fit-compare')}>Record comparison</button>
        </div>
        <div className="mt-3"><ErrorList errors={parsed.errors} /></div>
        {rows && (
          <>
            <table className="table-kv mt-3 font-mono text-xs">
              <thead><tr><th>Strategy</th><th>Failed</th><th>Holes left</th><th>Largest hole</th><th>Ext. fragmentation</th><th>Utilization</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.s}><td>{r.name}</td><td className={r.failed ? 'text-err' : 'text-ok'}>{r.failed}{r.failedList ? ` (${r.failedList})` : ''}</td><td>{r.holes}</td><td>{r.largest}</td><td>{pct(r.ext)}</td><td>{pct(r.util)}</td></tr>)}</tbody>
            </table>
            {best && <Callout tone="info">For this sequence, <b>{best.name}</b> placed the most processes{best.failed ? '' : ' (all of them)'} with {pct(best.ext)} external fragmentation at the end. Results depend on the workload — no strategy wins on every sequence.</Callout>}
          </>
        )}
      </Card>
      <Card kicker="Workload study" title="40 seeded random workloads (30 requests, 1000 KB)" actions={<button className="btn-ghost" onClick={() => setStressSeed(newSeed())}>New workloads</button>}>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stress}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
              <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
              <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
              <Legend />
              <Bar dataKey="success %" fill="#34D399" radius={[6, 6, 0, 0]} />
              <Bar dataKey="ext. frag %" fill="#FB7185" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-muted">Seed {stressSeed}. Every bar is computed by running the allocator on the generated requests.</p>
      </Card>
    </div>
  );
}

export default function MemoryPage() {
  const [text, setText] = useState(seqToText(CLASSIC));
  const [strategy, setStrategy] = useState<FitStrategy>('first');
  const seq = useMemo(() => { const p = parseSeq(text); return p.errors.length ? CLASSIC : p.reqs; }, [text]);
  return <ModuleLayout module="memory" watch={<Watch />} experiment={<Experiment />} code={<Code seq={seq} strategy={strategy} setStrategy={setStrategy} />} analyze={<Analyze text={text} setText={setText} />} />;
}
