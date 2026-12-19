import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Callout, Card, ErrorList, NumberField, Segmented, Select, Stat, TextField } from '@/components/common/ui';
import { Formula } from '@/components/common/Formula';
import { ExportMenu } from '@/components/common/ExportMenu';
import {
  BELADY_STRING, beladyCheck, compareReplacement, effectiveAccessTime, eatWithFaults, findAnomalies, REPLACEMENT_ALGORITHMS, REPLACEMENT_PSEUDOCODE, runReplacement, simulateTlb, TEXTBOOK_STRING, validateReferenceString, workingSets,
  type ReplacementAlgorithm, type ReplacementState, type TlbConfig, type TlbState,
} from '@/engines/paging';
import { useSafe } from '@/hooks/useSafe';
import { useGuide } from '@/stores/guide';
import { CODE } from '@/content/examples/code';
import { createRng, newSeed, randInt } from '@/utils/random';
import { downloadCSV } from '@/utils/export';
import { fmt, parseIntList, pct } from '@/utils/format';
import type { TraceStep } from '@/types/trace';

const algoName = (a: ReplacementAlgorithm) => REPLACEMENT_ALGORITHMS.find((x) => x.id === a)!.name;
const framesStr = (f: (number | null)[]) => `[${f.map((x) => (x === null ? '–' : x)).join(', ')}]`;

/* ───────────── Views ───────────── */

function ReplacementGrid({ all, upto, frameCount, algorithm }: { all: ReplacementState[]; upto: number; frameCount: number; algorithm: ReplacementAlgorithm }) {
  const cur = all[upto];
  const showBits = algorithm === 'SECOND_CHANCE' || algorithm === 'CLOCK';
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <table className="border-separate border-spacing-0.5 text-center font-mono text-xs">
          <thead>
            <tr><th className="pr-2 text-left text-[10px] font-normal text-muted">ref</th>{all.map((s, i) => <th key={i} className={`h-7 w-7 rounded ${i === upto ? 'bg-accent text-[#06101c]' : i < upto ? 'text-fg' : 'text-faint'}`}>{s.ref}</th>)}</tr>
          </thead>
          <tbody>
            {Array.from({ length: frameCount }, (_, f) => (
              <tr key={f}>
                <td className="pr-2 text-left text-[10px] text-muted">F{f}</td>
                {all.map((s, i) => {
                  const v = i <= upto ? s.frames[f] : null;
                  const changed = i <= upto && !s.hit && s.frames[f] === s.ref && (i === 0 || all[i - 1].frames[f] !== s.ref);
                  return <td key={i} className={`h-7 w-7 rounded border ${changed ? 'border-err bg-err/20 text-err' : i <= upto && s.hit && s.frames[f] === s.ref ? 'border-ok bg-ok/15 text-ok' : 'border-line'}`}>{v ?? ''}</td>;
                })}
              </tr>
            ))}
            <tr><td className="pr-2 text-left text-[10px] text-muted">result</td>{all.map((s, i) => <td key={i} className={`text-[10px] ${i > upto ? 'text-transparent' : s.hit ? 'text-ok' : 'text-err'}`}>{s.hit ? 'H' : 'F'}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2">
        {cur.frames.map((p, f) => (
          <div key={f} className={`w-20 rounded-xl border-2 p-2 text-center transition-all ${cur.victimFrame === f ? 'border-err shadow-glow' : p === cur.ref ? (cur.hit ? 'border-ok' : 'border-accent') : 'border-line'} ${cur.pointer === f ? 'ring-2 ring-accent2' : ''}`}>
            <div className="kicker">frame {f}{cur.pointer === f ? ' ◀' : ''}</div>
            <div className="font-mono text-xl font-bold">{p ?? '–'}</div>
            {showBits && <div className="text-[10px] text-muted">ref bit {cur.refBits[f] ?? 0}</div>}
            {algorithm === 'LFU' && <div className="text-[10px] text-muted">count {cur.counts[f] ?? 0}</div>}
          </div>
        ))}
        <div className="ml-auto grid grid-cols-2 gap-2 text-center">
          <div className="rounded-xl border border-line px-3 py-1"><div className="kicker">faults</div><div className="font-mono text-lg text-err">{cur.faults}</div></div>
          <div className="rounded-xl border border-line px-3 py-1"><div className="kicker">hits</div><div className="font-mono text-lg text-ok">{cur.hits}</div></div>
        </div>
      </div>
      {algorithm === 'FIFO' && <p className="font-mono text-[11px] text-muted">FIFO queue (oldest first): {cur.queue.join(' → ') || 'empty'}</p>}
    </div>
  );
}

function TlbView({ s, cfg }: { s: TraceStep<TlbState>; cfg: TlbConfig }) {
  const on = (k: string) => s.active?.includes(k);
  const box = (k: string, label: string, sub: string) => <div className={`rounded-xl border-2 px-3 py-2 text-center transition-all ${on(k) ? (s.state.outcome === 'page-fault' && k === 'disk' ? 'border-err shadow-glow' : 'border-accent shadow-glow') : 'border-line opacity-60'}`}><div className="text-sm font-semibold">{label}</div><div className="text-[10px] text-muted">{sub}</div></div>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs">
        {box('cpu', 'CPU', `page ${s.state.page}`)}<span>→</span>{box('tlb', 'TLB', `${cfg.tlbTime} ns`)}<span>→</span>{box('pt', 'Page table', `${cfg.memTime} ns`)}<span>→</span>{box('disk', 'Disk', `${cfg.faultTime} ns`)}<span>→</span>{box('mem', 'Memory', `${cfg.memTime} ns`)}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-card p-2"><div className="kicker mb-1">TLB (LRU, {cfg.tlbSize})</div>{s.state.tlb.map((e) => <div key={e.page} className={`font-mono text-xs ${e.page === s.state.page ? 'text-accent' : ''}`}>p{e.page} → f{e.frame}</div>)}</div>
        <div className="rounded-xl border border-line bg-card p-2"><div className="kicker mb-1">Page table</div>{Object.entries(s.state.pageTable).map(([p, f]) => <div key={p} className={`font-mono text-xs ${+p === s.state.page ? 'text-accent' : ''}`}>p{p} → f{f}</div>)}</div>
        <div className="rounded-xl border border-line bg-card p-2"><div className="kicker mb-1">Frames (FIFO)</div><div className="font-mono text-xs">{framesStr(s.state.frames)}</div><div className="mt-2 text-xs">This access: <b className={s.state.outcome === 'tlb-hit' ? 'text-ok' : s.state.outcome === 'page-fault' ? 'text-err' : 'text-warn'}>{s.state.time} ns</b></div></div>
      </div>
    </div>
  );
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const fifo = useMemo(() => runReplacement('FIFO', TEXTBOOK_STRING, 3), []);
  const lru = useMemo(() => runReplacement('LRU', TEXTBOOK_STRING, 3), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="vm-fifo" title="FIFO page replacement" subtitle={`Textbook string, 3 frames — ${fifo.faults} faults`} steps={fifo.trace} onComplete={() => complete('watch')} render={(_, i) => <ReplacementGrid all={fifo.steps} upto={i} frameCount={3} algorithm="FIFO" />} baseMs={900} />
      <ConceptTheater id="vm-lru" title="LRU on the same string" subtitle={`${lru.faults} faults — recency predicts the future better than arrival order`} steps={lru.trace} onComplete={() => complete('watch')} render={(_, i) => <ReplacementGrid all={lru.steps} upto={i} frameCount={3} algorithm="LRU" />} baseMs={900} />
    </div>
  );
}

function ReplacementStudio({ text, setText, frames, setFrames, algorithm, setAlgorithm }: Shared) {
  const { experiment } = useModuleCtx();
  const publish = useGuide((g) => g.publish);
  const [key, setKey] = useState(0);
  const parsed = useMemo(() => parseIntList(text), [text]);
  const errors = [...parsed.errors, ...(parsed.errors.length ? [] : validateReferenceString(parsed.values, frames))];
  const res = useSafe(() => runReplacement(algorithm, parsed.values, frames), [algorithm, parsed.values, frames]);
  const random = () => { const rng = createRng(newSeed()); setText(Array.from({ length: 18 }, () => randInt(rng, 0, 7)).join(' ')); };
  return (
    <Card kicker="Page replacement studio" title="Six algorithms, step by step">
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Reference string" value={text} onChange={setText} className="min-w-[260px] flex-1" />
        <NumberField label="Frames" value={frames} min={1} max={10} onChange={setFrames} className="w-24" />
        <Select label="Algorithm" value={algorithm} onChange={setAlgorithm} options={REPLACEMENT_ALGORITHMS.map((a) => ({ value: a.id, label: a.name }))} className="w-44" />
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className="btn-ghost text-xs" onClick={() => setText(TEXTBOOK_STRING.join(' '))}>Textbook string</button>
        <button className="btn-ghost text-xs" onClick={() => setText(BELADY_STRING.join(' '))}>Belady string</button>
        <button className="btn-ghost text-xs" onClick={random}>Random</button>
        <button className="btn-primary" disabled={!!errors.length || !res.value} onClick={() => { setKey((k) => k + 1); experiment('replacement'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={errors.length ? errors : res.error} /></div>
      {key > 0 && res.value && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label="Page faults" value={res.value.faults} tone="err" />
            <Stat label="Hits" value={res.value.hits} tone="ok" />
            <Stat label="Hit ratio" value={pct(res.value.hitRatio)} tone="accent" />
          </div>
          <ConceptTheater key={key} id="vm-studio" title={algoName(algorithm)} steps={res.value.trace} autoPlay baseMs={700}
            onStep={(s, i) => publish({ simulation: 'replacement', facts: { page_ref: s.state.ref, page_hit: s.state.hit, page_frames: framesStr(s.state.frames), page_prev_frames: i > 0 ? framesStr(res.value!.steps[i - 1].frames) : framesStr(Array(frames).fill(null)), page_reason: s.explanation, page_algorithm: algoName(algorithm) } })}
            render={(_, i) => <ReplacementGrid all={res.value!.steps} upto={i} frameCount={frames} algorithm={algorithm} />} />
        </div>
      )}
    </Card>
  );
}

function TlbSim() {
  const { experiment } = useModuleCtx();
  const [text, setText] = useState('1 2 3 1 2 4 1 5 2 1 3 4');
  const [cfg, setCfg] = useState<TlbConfig>({ tlbSize: 2, frames: 3, tlbTime: 10, memTime: 100, faultTime: 8000 });
  const [key, setKey] = useState(0);
  const parsed = useMemo(() => parseIntList(text), [text]);
  const sim = useSafe(() => { if (parsed.errors.length) throw new Error(parsed.errors.join(' ')); return simulateTlb(parsed.values, cfg); }, [parsed, cfg]);
  const set = (k: keyof TlbConfig) => (n: number) => setCfg({ ...cfg, [k]: n });
  return (
    <Card kicker="TLB simulator" title="CPU → TLB → page table → memory">
      <div className="flex flex-wrap items-end gap-3">
        <TextField label="Page references" value={text} onChange={setText} className="min-w-[220px] flex-1" />
        <NumberField label="TLB entries" value={cfg.tlbSize} min={1} max={8} onChange={set('tlbSize')} className="w-24" />
        <NumberField label="Frames" value={cfg.frames} min={1} max={10} onChange={set('frames')} className="w-24" />
        <NumberField label="TLB time" suffix="ns" value={cfg.tlbTime} min={0} onChange={set('tlbTime')} className="w-28" />
        <NumberField label="Memory time" suffix="ns" value={cfg.memTime} min={1} onChange={set('memTime')} className="w-28" />
        <NumberField label="Fault service" suffix="ns" value={cfg.faultTime} min={1} onChange={set('faultTime')} className="w-32" />
        <button className="btn-primary" disabled={!sim.value} onClick={() => { setKey((k) => k + 1); experiment('tlb'); }}>Run</button>
      </div>
      <div className="mt-3"><ErrorList errors={sim.error} /></div>
      {key > 0 && sim.value && (
        <div className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="TLB hits" value={sim.value.counts.tlbHit} tone="ok" />
            <Stat label="TLB misses" value={sim.value.counts.tlbMiss} tone="warn" />
            <Stat label="Page faults" value={sim.value.counts.fault} tone="err" />
            <Stat label="Average access" value={`${fmt(sim.value.avgTime)} ns`} tone="accent" />
          </div>
          <ConceptTheater key={key} id="tlb-lab" title="Address translation with a TLB" steps={sim.value.trace} autoPlay baseMs={900} render={(s) => <TlbView s={s} cfg={cfg} />} />
        </div>
      )}
    </Card>
  );
}

interface Shared { text: string; setText: (s: string) => void; frames: number; setFrames: (n: number) => void; algorithm: ReplacementAlgorithm; setAlgorithm: (a: ReplacementAlgorithm) => void }

function Experiment(p: Shared) {
  return <div className="space-y-5"><ReplacementStudio {...p} /><TlbSim /></div>;
}

function Code({ text, frames, algorithm, setAlgorithm }: Shared) {
  const { complete } = useModuleCtx();
  const parsed = useMemo(() => parseIntList(text), [text]);
  const res = useSafe(() => runReplacement(algorithm, parsed.values, frames), [algorithm, parsed.values, frames]);
  return (
    <div className="space-y-3">
      <Segmented label="Algorithm" value={algorithm} onChange={setAlgorithm} options={REPLACEMENT_ALGORITHMS.map((a) => ({ value: a.id, label: a.short }))} />
      {res.value ? <ExecutionStudio key={algorithm} title={`${algoName(algorithm)} · ${frames} frames`} steps={res.value.trace} pseudocode={REPLACEMENT_PSEUDOCODE} c={CODE.replacement.c} python={CODE.replacement.python} onComplete={() => complete('code')} center={(_, i) => <ReplacementGrid all={res.value!.steps} upto={i} frameCount={frames} algorithm={algorithm} />} /> : <ErrorList errors={res.error} />}
    </div>
  );
}

function Analyze({ text, frames }: Shared) {
  const { experiment } = useModuleCtx();
  const parsed = useMemo(() => parseIntList(text), [text]);
  const cmp = useSafe(() => compareReplacement(parsed.values, frames), [parsed.values, frames]);
  const [bText, setBText] = useState(BELADY_STRING.join(' '));
  const bParsed = useMemo(() => parseIntList(bText), [bText]);
  const belady = useSafe(() => {
    const fifo = beladyCheck(bParsed.values, 7, 'FIFO');
    const lru = beladyCheck(bParsed.values, 7, 'LRU');
    const opt = beladyCheck(bParsed.values, 7, 'OPT');
    return { data: fifo.map((r, i) => ({ frames: r.frames, FIFO: r.faults, LRU: lru[i].faults, OPT: opt[i].faults })), anomalies: findAnomalies(fifo) };
  }, [bParsed.values]);
  const [h, setH] = useState(80);
  const [t, setT] = useState(10);
  const [m, setM] = useState(100);
  const [p, setP] = useState(0.1);
  const [svc, setSvc] = useState(8);
  const [delta, setDelta] = useState(4);
  const ws = useMemo(() => (parsed.errors.length || !parsed.values.length ? null : workingSets(parsed.values, Math.max(1, delta))), [parsed, delta]);
  const maxWss = ws ? Math.max(...ws.map((w) => w.length)) : 0;
  const faultCurve = useSafe(() => Array.from({ length: 8 }, (_, i) => ({ frames: i + 1, 'LRU fault rate %': +fmt((100 * runReplacement('LRU', parsed.values, i + 1).faults) / parsed.values.length) })), [parsed.values]);
  return (
    <div className="space-y-5">
      <Card kicker="Algorithm comparison" title={`All six algorithms on your string · ${frames} frames`} actions={cmp.value && <ExportMenu actions={[{ label: 'Comparison CSV', run: () => downloadCSV('page-replacement-comparison.csv', cmp.value!.map((r) => ({ Algorithm: algoName(r.algorithm), Faults: r.faults, Hits: r.hits, 'Hit ratio': fmt(r.hitRatio, 4) }))) }]} />}>
        <ErrorList errors={cmp.error} />
        {cmp.value && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={cmp.value.map((r) => ({ name: REPLACEMENT_ALGORITHMS.find((a) => a.id === r.algorithm)!.short, faults: r.faults, hits: r.hits }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="faults" fill="#FB7185" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="hits" fill="#34D399" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div>
              <table className="table-kv font-mono text-xs"><thead><tr><th>Algorithm</th><th>Faults</th><th>Hit ratio</th></tr></thead><tbody>{[...cmp.value].sort((a, b) => a.faults - b.faults).map((r) => <tr key={r.algorithm}><td>{algoName(r.algorithm)}</td><td>{r.faults}</td><td>{pct(r.hitRatio)}</td></tr>)}</tbody></table>
              <p className="mt-2 text-xs text-muted">OPT is a lower bound (it needs the future). {(() => { const opt = cmp.value!.find((r) => r.algorithm === 'OPT')!.faults; const best = [...cmp.value!].filter((r) => r.algorithm !== 'OPT').sort((a, b) => a.faults - b.faults)[0]; return `Best realizable algorithm here: ${algoName(best.algorithm)} with ${best.faults} faults (${best.faults - opt} more than optimal).`; })()}</p>
            </div>
          </div>
        )}
      </Card>
      <Card kicker="Belady's anomaly" title="Can more frames cause more faults?">
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="Reference string" value={bText} onChange={setBText} className="min-w-[260px] flex-1" />
          <button className="btn-ghost" onClick={() => setBText(BELADY_STRING.join(' '))}>Classic anomaly string</button>
          <button className="btn-primary" disabled={!belady.value} onClick={() => experiment('belady')}>Record experiment</button>
        </div>
        <div className="mt-3"><ErrorList errors={belady.error} /></div>
        {belady.value && (
          <>
            <div className="mt-3 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={belady.value.data}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="frames" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Legend />
                  <Line dataKey="FIFO" stroke="#FB7185" strokeWidth={3} />
                  <Line dataKey="LRU" stroke="#22D3EE" strokeWidth={2} />
                  <Line dataKey="OPT" stroke="#34D399" strokeWidth={2} strokeDasharray="4 3" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <Callout tone={belady.value.anomalies.length ? 'warn' : 'ok'}>{belady.value.anomalies.length ? `Anomaly found: FIFO has MORE faults with ${belady.value.anomalies.join(', ')} frames than with one fewer. LRU and OPT are stack algorithms, so they never show this.` : 'No anomaly on this string — FIFO faults never increase as frames are added here.'}</Callout>
          </>
        )}
      </Card>
      <Card kicker="Effective access time" title="TLB hit ratio and page-fault rate">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <NumberField label="TLB hit ratio" suffix="%" value={h} min={0} max={100} onChange={(n) => setH(Math.max(0, Math.min(100, n || 0)))} className="w-32" />
              <NumberField label="TLB time" suffix="ns" value={t} min={0} onChange={setT} className="w-28" />
              <NumberField label="Memory time" suffix="ns" value={m} min={1} onChange={setM} className="w-28" />
            </div>
            <Formula tex={`EAT = ${fmt(h / 100)}(${t}+${m}) + ${fmt(1 - h / 100)}(${t}+2\\times${m}) = ${fmt(effectiveAccessTime(h / 100, t, m))}\\text{ ns}`} />
            <p className="text-xs text-muted">Slowdown vs. a single memory access: {fmt(effectiveAccessTime(h / 100, t, m) / m)}×</p>
          </div>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              <NumberField label="Fault rate p" suffix="%" step={0.01} value={p} min={0} max={100} onChange={(n) => setP(Math.max(0, Math.min(100, n || 0)))} className="w-32" />
              <NumberField label="Fault service" suffix="ms" value={svc} min={1} onChange={setSvc} className="w-32" />
            </div>
            <Formula tex={`EAT = (1-${fmt(p / 100, 4)})\\times${m} + ${fmt(p / 100, 4)}\\times${svc * 1e6} = ${fmt(eatWithFaults(p / 100, m, svc * 1e6))}\\text{ ns}`} />
            <p className="text-xs text-muted">To keep slowdown under 10%, the fault rate must be below {fmt((100 * (0.1 * m)) / (svc * 1e6 - m), 6)}% (one fault per {Math.round((svc * 1e6 - m) / (0.1 * m)).toLocaleString()} accesses).</p>
          </div>
        </div>
      </Card>
      <Card kicker="Working set & thrashing" title="How many frames does your reference string need?">
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label="Window Δ" value={delta} min={1} max={20} onChange={(n) => { setDelta(n); experiment('working-set'); }} className="w-28" />
          <span className="text-sm text-muted">Largest working set: <b className="text-fg">{maxWss}</b> pages · you allocated <b className={frames < maxWss ? 'text-err' : 'text-ok'}>{frames}</b> frames</span>
        </div>
        {ws && (
          <div className="mt-3 overflow-x-auto">
            <table className="table-kv text-center font-mono text-[11px]">
              <thead><tr><th>t</th>{parsed.values.map((_, i) => <th key={i}>{i}</th>)}</tr></thead>
              <tbody>
                <tr><td>ref</td>{parsed.values.map((r, i) => <td key={i}>{r}</td>)}</tr>
                <tr><td>|W|</td>{ws.map((w, i) => <td key={i} className={w.length > frames ? 'text-err' : ''} title={`{${w.join(', ')}}`}>{w.length}</td>)}</tr>
              </tbody>
            </table>
          </div>
        )}
        {faultCurve.value && (
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={faultCurve.value}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                <XAxis dataKey="frames" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                <Line dataKey="LRU fault rate %" stroke="#A78BFA" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        <Callout tone={frames < maxWss ? 'warn' : 'info'}>{frames < maxWss ? `With ${frames} frames, some windows need up to ${maxWss} pages, so the process faults heavily whenever its locality is larger than its allocation. If many processes are in this situation the CPU spends its time servicing faults — thrashing.` : `${frames} frames cover every working set of size Δ=${delta}; faults should be limited to compulsory misses and locality changes.`} The curve shows the fault rate computed with LRU for 1–8 frames.</Callout>
      </Card>
    </div>
  );
}

export default function VirtualMemoryPage() {
  const [text, setText] = useState(TEXTBOOK_STRING.join(' '));
  const [frames, setFrames] = useState(3);
  const [algorithm, setAlgorithm] = useState<ReplacementAlgorithm>('FIFO');
  const shared: Shared = { text, setText, frames, setFrames, algorithm, setAlgorithm };
  return <ModuleLayout module="virtual-memory" watch={<Watch />} experiment={<Experiment {...shared} />} code={<Code {...shared} />} analyze={<Analyze {...shared} />} />;
}
