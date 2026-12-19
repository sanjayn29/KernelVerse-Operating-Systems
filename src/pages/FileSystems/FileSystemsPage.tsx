import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronDown, ChevronRight, File, Folder } from 'lucide-react';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Callout, Card, ErrorList, KV, NumberField, Segmented, Select, Stat, TextField } from '@/components/common/ui';
import {
  accessPath, chmodNode, createDisk, createFile, createFileSystem, createNode, deleteFile, deleteNode, fileStats, modeString, moveNode, pathOf, readFileTrace, renameNode, writeFile,
  type DiskState, type FileAllocMethod, type FileSystem,
} from '@/engines/files';
import { useSafe } from '@/hooks/useSafe';
import { CODE } from '@/content/examples/code';
import { colorFor } from '@/utils/colors';

const METHODS: FileAllocMethod[] = ['contiguous', 'linked', 'indexed'];
const METHOD_LABEL: Record<FileAllocMethod, string> = { contiguous: 'Contiguous', linked: 'Linked', indexed: 'Indexed' };

/* ───────────── VFS ───────────── */

function seedFs(): FileSystem {
  let fs = createFileSystem(64, 512, Date.now());
  const add = (parent: string, name: string, type: 'file' | 'dir', content = '') => {
    const pid = Object.values(fs.nodes).find((n) => pathOf(fs, n.id) === parent)!.id;
    const r = createNode(fs, pid, name, type, { content, clock: Date.now(), owner: parent === '/' && type === 'dir' && name !== 'home' ? 'root' : 'student' });
    if (r.ok) fs = r.fs;
  };
  add('/', 'home', 'dir'); add('/', 'etc', 'dir'); add('/', 'tmp', 'dir');
  add('/home', 'student', 'dir');
  add('/home/student', 'notes.txt', 'file', 'Inodes store metadata; directories map names to inode numbers.\n'.repeat(12));
  add('/home/student', 'projects', 'dir');
  add('/etc', 'hostname', 'file', 'kernelverse\n');
  return fs;
}

function Tree({ fs, id, sel, setSel, open, toggle, depth = 0 }: { fs: FileSystem; id: number; sel: number; setSel: (n: number) => void; open: Set<number>; toggle: (n: number) => void; depth?: number }) {
  const n = fs.nodes[id];
  if (!n) return null;
  const isOpen = open.has(id);
  return (
    <div>
      <button onClick={() => { setSel(id); if (n.type === 'dir') toggle(id); }} className={`flex w-full items-center gap-1 rounded px-1 py-0.5 text-left text-sm ${sel === id ? 'bg-accent/20 text-accent' : 'hover:bg-card2'}`} style={{ paddingLeft: depth * 14 + 4 }}>
        {n.type === 'dir' ? (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span className="w-[13px]" />}
        {n.type === 'dir' ? <Folder size={14} className="text-warn" /> : <File size={14} className="text-muted" />}
        <span className="truncate font-mono text-xs">{n.name}</span>
      </button>
      {n.type === 'dir' && isOpen && [...n.children].sort((a, b) => (fs.nodes[a].type === fs.nodes[b].type ? fs.nodes[a].name.localeCompare(fs.nodes[b].name) : fs.nodes[a].type === 'dir' ? -1 : 1)).map((c) => <Tree key={c} fs={fs} id={c} sel={sel} setSel={setSel} open={open} toggle={toggle} depth={depth + 1} />)}
    </div>
  );
}

function FileExplorer() {
  const { experiment } = useModuleCtx();
  const [fs, setFs] = useState<FileSystem>(seedFs);
  const [sel, setSel] = useState(1);
  const [open, setOpen] = useState<Set<number>>(new Set([1, 2]));
  const [name, setName] = useState('report.txt');
  const [rename, setRename] = useState('');
  const [dest, setDest] = useState('1');
  const [mode, setMode] = useState('644');
  const [draft, setDraft] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const node = fs.nodes[sel] ?? fs.nodes[1];
  const toggle = (n: number) => setOpen((o) => { const x = new Set(o); if (x.has(n)) x.delete(n); else x.add(n); return x; });
  const apply = (r: ReturnType<typeof createNode>, after?: (id: number) => void) => {
    if (r.ok) { setFs(r.fs); setMsg({ ok: true, text: r.message }); after?.(r.id); experiment('vfs'); }
    else setMsg({ ok: false, text: r.error });
  };
  const parentForNew = node.type === 'dir' ? node.id : node.parent ?? 1;
  const dirs = Object.values(fs.nodes).filter((n) => n.type === 'dir' && n.id !== node.id).map((n) => ({ value: String(n.id), label: pathOf(fs, n.id) }));
  const used = fs.bitmap.filter(Boolean).length;
  return (
    <Card kicker="Virtual file explorer" title="Directories, inodes and the free-block bitmap">
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <div className="max-h-80 overflow-y-auto rounded-xl border border-line bg-bg2 p-2"><Tree fs={fs} id={1} sel={sel} setSel={(n) => { setSel(n); setDraft(null); setRename(fs.nodes[n]?.name ?? ''); setMode((fs.nodes[n]?.mode ?? 0o644).toString(8)); }} open={open} toggle={toggle} /></div>
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-card p-3 text-sm">
              <div className="kicker mb-1">Inode {node.id}</div>
              <KV k="Path" v={<span className="font-mono">{pathOf(fs, node.id)}</span>} />
              <KV k="Type" v={node.type === 'dir' ? 'directory' : 'regular file'} />
              <KV k="Size" v={node.type === 'dir' ? `${node.children.length} entries` : `${node.size} bytes`} />
              <KV k="Blocks" v={<span className="font-mono">{node.blocks.length ? node.blocks.join(', ') : '—'}</span>} />
              <KV k="Owner / group" v={`${node.owner} / ${node.group}`} />
              <KV k="Mode" v={<span className="font-mono">{modeString(node.mode, node.type)} ({node.mode.toString(8)})</span>} />
              <KV k="Modified" v={new Date(node.modified).toLocaleTimeString()} />
            </div>
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <TextField label={`New in ${pathOf(fs, parentForNew)}`} value={name} onChange={setName} className="w-40" />
                <button className="btn-ghost text-xs" onClick={() => apply(createNode(fs, parentForNew, name, 'file', { clock: Date.now() }), (id) => { setSel(id); setOpen((o) => new Set([...o, parentForNew])); })}>+ File</button>
                <button className="btn-ghost text-xs" onClick={() => apply(createNode(fs, parentForNew, name, 'dir', { clock: Date.now() }), (id) => { setSel(id); setOpen((o) => new Set([...o, parentForNew])); })}>+ Folder</button>
              </div>
              {node.id !== 1 && (
                <>
                  <div className="flex flex-wrap items-end gap-2"><TextField label="Rename to" value={rename} onChange={setRename} className="w-40" /><button className="btn-ghost text-xs" onClick={() => apply(renameNode(fs, node.id, rename))}>Rename</button></div>
                  <div className="flex flex-wrap items-end gap-2"><Select label="Move to" value={dest} onChange={setDest} options={dirs} className="w-40" /><button className="btn-ghost text-xs" onClick={() => apply(moveNode(fs, node.id, +dest))}>Move</button></div>
                  <div className="flex flex-wrap items-end gap-2"><TextField label="chmod (octal)" value={mode} onChange={setMode} className="w-28" /><button className="btn-ghost text-xs" onClick={() => apply(/^[0-7]{3}$/.test(mode) ? chmodNode(fs, node.id, parseInt(mode, 8)) : { ok: false, error: 'Mode must be three octal digits, e.g. 644.' })}>Apply</button>
                    <button className="btn-ghost text-xs text-err" onClick={() => { if (window.confirm(`Delete ${pathOf(fs, node.id)}${node.type === 'dir' ? ' and everything inside it' : ''}? (simulated file system only)`)) apply(deleteNode(fs, node.id), () => setSel(node.parent ?? 1)); }}>Delete</button></div>
                </>
              )}
            </div>
          </div>
          {node.type === 'file' && (
            <div>
              <textarea aria-label="File contents" className="input h-28 w-full font-mono text-xs" value={draft ?? node.content} onChange={(e) => setDraft(e.target.value)} />
              <div className="mt-1 flex items-center gap-2"><button className="btn-primary text-xs" disabled={draft === null} onClick={() => { apply(writeFile(fs, node.id, draft ?? '', Date.now())); setDraft(null); }}>Save</button><span className="text-xs text-muted">{(draft ?? node.content).length} bytes → {Math.ceil((draft ?? node.content).length / fs.blockSize)} block(s) of {fs.blockSize} B</span></div>
            </div>
          )}
          {msg && <Callout tone={msg.ok ? 'ok' : 'err'}>{msg.text}</Callout>}
          <div>
            <div className="kicker mb-1">Free-space bitmap · {used}/{fs.bitmap.length} blocks used</div>
            <div className="grid grid-cols-16 gap-0.5" style={{ gridTemplateColumns: 'repeat(16, minmax(0, 1fr))' }}>
              {fs.bitmap.map((u, i) => <div key={i} title={`block ${i}: ${u ? 'used' : 'free'}`} className={`h-4 rounded-sm ${node.blocks.includes(i) ? 'bg-accent' : u ? 'bg-accent2/60' : 'bg-line'}`} />)}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

/* ───────────── Block allocation ───────────── */

function DiskGrid({ d, highlight = [], path = [] }: { d: DiskState; highlight?: number[]; path?: number[] }) {
  const names = d.files.map((f) => f.name);
  const cols = d.blocks.length <= 32 ? 8 : 16;
  return (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {d.blocks.map((b, i) => {
        const hi = highlight.includes(i);
        const onPath = path.includes(i);
        return (
          <div key={i} title={b.file ? `${b.file} · ${b.role}${b.next !== null ? ` → ${b.next}` : ''}` : 'free'} className={`relative flex h-10 flex-col items-center justify-center rounded border text-[9px] transition-all ${hi ? 'scale-110 border-white shadow-glow' : onPath ? 'border-accent' : 'border-line'}`} style={{ background: b.file ? colorFor(b.file, names) : undefined, opacity: path.length && !onPath && b.file ? 0.45 : 1 }}>
            <span className={`absolute left-0.5 top-0 font-mono ${b.file ? 'text-[#06101c]/70' : 'text-faint'}`}>{i}</span>
            {b.file && <span className="font-mono font-bold text-[#06101c]">{b.role === 'index' ? 'IDX' : b.file.slice(0, 3)}</span>}
            {b.file && d.method === 'linked' && <span className="font-mono text-[#06101c]/80">→{b.next ?? '∅'}</span>}
          </div>
        );
      })}
    </div>
  );
}

function DirectoryTable({ d }: { d: DiskState }) {
  return (
    <table className="table-kv font-mono text-xs">
      <thead><tr><th>File</th><th>{d.method === 'indexed' ? 'Index block' : 'Start'}</th><th>{d.method === 'contiguous' ? 'Length' : 'Blocks'}</th></tr></thead>
      <tbody>{d.files.map((f) => <tr key={f.name}><td>{f.name}</td><td>{f.start}</td><td>{d.method === 'contiguous' ? f.size : f.blocks.join(', ')}</td></tr>)}</tbody>
    </table>
  );
}

function buildDisk(method: FileAllocMethod, size: number, files: { name: string; size: number }[], seed = 5): { disk: DiskState; failed: string[] } {
  let d = createDisk(method, size);
  const failed: string[] = [];
  files.forEach((f, i) => { const r = createFile(d, f.name, f.size, seed + i); if (r.ok) d = r.state; else failed.push(f.name); });
  return { disk: d, failed };
}

const DEMO_FILES = [{ name: 'boot', size: 3 }, { name: 'mail', size: 5 }, { name: 'list', size: 4 }, { name: 'jeep', size: 2 }];

function Watch() {
  const { complete } = useModuleCtx();
  const disks = useMemo(() => METHODS.map((m) => buildDisk(m, 32, DEMO_FILES).disk), []);
  const traces = useMemo(() => disks.map((d) => readFileTrace(d, 'mail')), [disks]);
  return (
    <div className="space-y-5">
      {METHODS.map((m, i) => {
        const trace = traces[i];
        return <ConceptTheater key={m} id={`fs-${m}`} title={`Reading "mail" — ${METHOD_LABEL[m]} allocation`} subtitle={`${trace.length} block reads for 5 data blocks`} steps={trace} onComplete={() => complete('watch')} render={(s) => <div className="space-y-3"><DiskGrid d={disks[i]} highlight={s.state.reading !== null ? [s.state.reading] : []} path={s.state.path} /><DirectoryTable d={disks[i]} /></div>} baseMs={900} />;
      })}
    </div>
  );
}

function AllocationSim() {
  const { experiment } = useModuleCtx();
  const [method, setMethod] = useState<FileAllocMethod>('contiguous');
  const [size, setSize] = useState(32);
  const [disk, setDisk] = useState<DiskState>(() => buildDisk('contiguous', 32, DEMO_FILES).disk);
  const [name, setName] = useState('data');
  const [fsize, setFsize] = useState(6);
  const [seed, setSeed] = useState(11);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [touched, setTouched] = useState<number[]>([]);
  const [readName, setReadName] = useState('');
  const [k, setK] = useState(2);
  const [readKey, setReadKey] = useState(0);
  const reset = (m = method, s = size) => { try { setDisk(createDisk(m, s)); setMsg(null); setTouched([]); setReadKey(0); } catch (e) { setMsg({ ok: false, text: (e as Error).message }); } };
  const target = disk.files.find((f) => f.name === readName) ?? disk.files[0];
  const trace = useSafe(() => (target ? readFileTrace(disk, target.name) : null), [disk, target?.name]);
  const access = useSafe(() => (target ? accessPath(disk, target.name, k) : null), [disk, target?.name, k]);
  const st = fileStats(disk);
  return (
    <Card kicker="File allocation simulator" title="Contiguous · Linked · Indexed" actions={<Segmented label="Allocation method" value={method} onChange={(m) => { setMethod(m); reset(m); }} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />}>
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Disk blocks" value={size} min={8} max={256} onChange={setSize} className="w-28" />
        <button className="btn-ghost" onClick={() => reset()}>Format disk</button>
        <TextField label="File name" value={name} onChange={setName} className="w-28" />
        <NumberField label="Blocks" value={fsize} min={1} max={64} onChange={setFsize} className="w-24" />
        <button className="btn-primary" onClick={() => { const r = createFile(disk, name, fsize, seed); setSeed((x) => x + 1); setMsg({ ok: r.ok, text: r.message }); if (r.ok) { setDisk(r.state); setTouched(r.touched); setReadName(name.trim()); setName(`f${r.state.files.length + 1}`); } experiment('file-alloc'); }}>Create file</button>
      </div>
      {disk.files.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{disk.files.map((f) => <button key={f.name} className="btn-ghost px-2 py-1 text-xs" onClick={() => { const r = deleteFile(disk, f.name); setDisk(r.state); setTouched(r.touched); setMsg({ ok: true, text: r.message }); }}>Delete {f.name}</button>)}</div>}
      {msg && <div className="mt-3"><Callout tone={msg.ok ? 'ok' : 'err'}>{msg.text}</Callout></div>}
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_auto]">
        <DiskGrid d={disk} highlight={touched} />
        <DirectoryTable d={disk} />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-5">
        <Stat label="Used" value={st.used} /><Stat label="Free" value={st.free} /><Stat label="Largest free run" value={st.largestFreeRun} hint={method === 'contiguous' ? 'max new file size' : 'irrelevant for this method'} /><Stat label="Index overhead" value={st.overheadBlocks} /><Stat label="Files" value={st.files} />
      </div>
      {target && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-end gap-3">
            <Select label="Read file" value={target.name} onChange={setReadName} options={disk.files.map((f) => ({ value: f.name, label: f.name }))} className="w-32" />
            <NumberField label="Random access: block k" value={k} min={0} max={target.size - 1} onChange={setK} className="w-44" />
            <button className="btn-ghost" disabled={!trace.value} onClick={() => setReadKey((x) => x + 1)}>Animate sequential read</button>
          </div>
          <ErrorList errors={access.error} />
          {access.value && <p className="text-sm">To reach block {k} of <b>{target.name}</b>: read <b>{access.value.length}</b> disk block(s) → <span className="font-mono">[{access.value.join(' → ')}]</span>.</p>}
          {readKey > 0 && trace.value && <ConceptTheater key={readKey} id="fs-read" title={`Sequential read of ${target.name}`} steps={trace.value} autoPlay baseMs={600} render={(s) => <DiskGrid d={disk} highlight={s.state.reading !== null ? [s.state.reading] : []} path={s.state.path} />} />}
        </div>
      )}
    </Card>
  );
}

function Experiment() {
  return <div className="space-y-5"><FileExplorer /><AllocationSim /></div>;
}

function Code() {
  const { complete } = useModuleCtx();
  const [method, setMethod] = useState<FileAllocMethod>('linked');
  const disk = useMemo(() => buildDisk(method, 32, DEMO_FILES).disk, [method]);
  const trace = useMemo(() => readFileTrace(disk, 'mail'), [disk]);
  const pseudo = method === 'contiguous'
    ? ['entry ← directory.lookup(name)', 'for k in 0 .. length−1:', '    read block (start + k)']
    : method === 'linked'
      ? ['entry ← directory.lookup(name)', 'b ← entry.start', 'while b ≠ nil:', '    read block b; b ← b.next']
      : ['entry ← directory.lookup(name)', 'idx ← read block entry.index', 'for k in 0 .. size−1:', '    read block idx[k]'];
  const lineOf = (_: unknown, i?: number) => (method === 'indexed' ? (i === 0 ? 2 : 4) : method === 'linked' ? 4 : 3);
  return (
    <div className="space-y-3">
      <Segmented label="Method" value={method} onChange={setMethod} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} />
      <ExecutionStudio key={method} title={`Reading a file — ${METHOD_LABEL[method]}`} steps={trace} pseudocode={pseudo} c={CODE.files.c} python={CODE.files.python} lineOf={(s) => lineOf(s, trace.indexOf(s))} onComplete={() => complete('code')} center={(s) => <DiskGrid d={disk} highlight={s.state.reading !== null ? [s.state.reading] : []} path={s.state.path} />} />
    </div>
  );
}

function Analyze() {
  const { experiment } = useModuleCtx();
  const [text, setText] = useState('a:6 b:3 c:8 d:2 e:5 -b f:4 g:7');
  const [size, setSize] = useState(32);
  const parsed = useMemo(() => {
    const ops: { op: 'add' | 'del'; name: string; size: number }[] = [];
    const errors: string[] = [];
    for (const t of text.trim().split(/\s+/).filter(Boolean)) {
      const a = /^(\w{1,8}):(\d+)$/.exec(t); const d = /^-(\w{1,8})$/.exec(t);
      if (a && +a[2] >= 1 && +a[2] <= 64) ops.push({ op: 'add', name: a[1], size: +a[2] });
      else if (d) ops.push({ op: 'del', name: d[1], size: 0 });
      else errors.push(`"${t}" — use name:blocks to create or -name to delete.`);
    }
    return { ops, errors };
  }, [text]);
  const rows = useMemo(() => {
    if (parsed.errors.length || size < 8 || size > 256) return null;
    return METHODS.map((m) => {
      let d = createDisk(m, size);
      const failed: string[] = [];
      parsed.ops.forEach((o, i) => {
        if (o.op === 'add') { const r = createFile(d, o.name, o.size, 7 + i); if (r.ok) d = r.state; else failed.push(o.name); }
        else d = deleteFile(d, o.name).state;
      });
      const st = fileStats(d);
      const seq = d.files.reduce((a, f) => a + readFileTrace(d, f.name).length, 0);
      const rnd = d.files.reduce((a, f) => a + accessPath(d, f.name, f.size - 1).length, 0);
      return { m, name: METHOD_LABEL[m], failed, st, seq, rnd, files: d.files.length };
    });
  }, [parsed, size]);
  return (
    <div className="space-y-5">
      <Card kicker="Allocation comparison" title="Same workload, three allocation methods">
        <div className="flex flex-wrap items-end gap-3">
          <TextField label="Workload (name:blocks, -name deletes)" value={text} onChange={setText} className="min-w-[260px] flex-1" />
          <NumberField label="Disk blocks" value={size} min={8} max={256} onChange={setSize} className="w-28" />
          <button className="btn-primary" disabled={!rows} onClick={() => experiment('alloc-compare')}>Record comparison</button>
        </div>
        <div className="mt-3"><ErrorList errors={parsed.errors} /></div>
        {rows && (
          <>
            <table className="table-kv mt-3 font-mono text-xs">
              <thead><tr><th>Method</th><th>Failed creates</th><th>Overhead blocks</th><th>Largest free run</th><th>Reads: all files sequentially</th><th>Reads: last block of each file</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.m}><td>{r.name}</td><td className={r.failed.length ? 'text-err' : 'text-ok'}>{r.failed.length ? r.failed.join(', ') : 'none'}</td><td>{r.st.overheadBlocks}</td><td>{r.st.largestFreeRun}</td><td>{r.seq}</td><td>{r.rnd}</td></tr>)}</tbody>
            </table>
            <div className="mt-3 h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={rows.map((r) => ({ name: r.name, 'sequential reads': r.seq, 'random-access reads': r.rnd }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="sequential reads" fill="#22D3EE" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="random-access reads" fill="#A78BFA" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Callout tone="info">Contiguous gives 1 read per random access but can fail when free space is fragmented ({rows[0].failed.length} failure(s) here). Linked never fragments externally but random access walks the chain ({rows[1].rnd} reads). Indexed costs one index block per file ({rows[2].st.overheadBlocks} here) and needs 2 reads per random access.</Callout>
          </>
        )}
      </Card>
    </div>
  );
}

export default function FileSystemsPage() {
  return <ModuleLayout module="file-systems" watch={<Watch />} experiment={<Experiment />} code={<Code />} analyze={<Analyze />} />;
}
