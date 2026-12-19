import { useMemo, useState } from 'react';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, Select, TextField, Toggle } from '@/components/common/ui';
import { aclFor, capabilitiesFor, checkAccess, matrixCheck, parseMode, rwx, type AccessDecision, type AccessMatrix, type Op, type Right, type SimFile, type SimUser } from '@/engines/security';
import { CODE } from '@/content/examples/code';
import { TraceRecorder, type TraceStep } from '@/types/trace';

const OPS: Op[] = ['r', 'w', 'x'];
const OP_NAME: Record<Op, string> = { r: 'read', w: 'write', x: 'execute' };
const RIGHTS: Right[] = ['read', 'write', 'execute', 'owner', 'switch'];
const PSEUDO = ['if user.uid == 0: allow r/w (x needs any x bit)', 'if user == file.owner: bits ← owner bits', 'else if file.group ∈ user.groups: bits ← group bits', 'else: bits ← other bits', 'allow iff the requested bit is set in bits'];

const USERS: SimUser[] = [
  { name: 'alice', groups: ['staff', 'dev'] },
  { name: 'bob', groups: ['dev'] },
  { name: 'guest', groups: ['guests'] },
  { name: 'root', groups: ['root'], isRoot: true },
];
const FILES: SimFile[] = [
  { name: 'report.txt', owner: 'alice', group: 'staff', mode: 0o640 },
  { name: 'build.sh', owner: 'bob', group: 'dev', mode: 0o750 },
  { name: 'secret.key', owner: 'alice', group: 'staff', mode: 0o600 },
  { name: 'notes.md', owner: 'alice', group: 'dev', mode: 0o464 },
];

interface CheckState { user: string; file: string; op: Op; decision: AccessDecision | null; stage: number }

/** Builds a step-by-step trace from the real permission checker's reasoning. */
function permissionTrace(checks: { user: SimUser; file: SimFile; op: Op }[]) {
  const rec = new TraceRecorder<CheckState>();
  for (const c of checks) {
    const d = checkAccess(c.user, c.file, c.op);
    const classLine = d.matchedClass === 'root' ? 1 : d.matchedClass === 'owner' ? 2 : d.matchedClass === 'group' ? 3 : 4;
    rec.push({ time: rec.length, state: { user: c.user.name, file: c.file.name, op: c.op, decision: null, stage: 0 }, decision: `${c.user.name} → ${OP_NAME[c.op]} ${c.file.name}`, explanation: d.reasons[0], active: ['request'], line: 1 });
    rec.push({ time: rec.length, state: { user: c.user.name, file: c.file.name, op: c.op, decision: d, stage: 1 }, decision: `Class: ${d.matchedClass}`, explanation: d.reasons[1], active: [d.matchedClass], line: classLine });
    if (d.reasons[2]) rec.push({ time: rec.length, state: { user: c.user.name, file: c.file.name, op: c.op, decision: d, stage: 2 }, decision: d.granted ? 'GRANTED' : 'DENIED', explanation: d.reasons[2], active: [d.granted ? 'ok' : 'err'], line: 5 });
    else rec.push({ time: rec.length, state: { user: c.user.name, file: c.file.name, op: c.op, decision: d, stage: 2 }, decision: d.granted ? 'GRANTED' : 'DENIED', explanation: d.granted ? 'Access granted.' : 'Access denied.', active: [d.granted ? 'ok' : 'err'], line: 1 });
  }
  return rec.done();
}

function ModeBits({ mode, cls }: { mode: number; cls?: string }) {
  const groups = [{ k: 'owner', b: (mode >> 6) & 7 }, { k: 'group', b: (mode >> 3) & 7 }, { k: 'other', b: mode & 7 }];
  return (
    <div className="flex gap-2">
      {groups.map((g) => (
        <div key={g.k} className={`rounded-lg border-2 px-2 py-1 text-center transition-all ${cls === g.k ? 'border-accent shadow-glow' : 'border-line opacity-70'}`}>
          <div className="kicker">{g.k}</div>
          <div className="font-mono text-lg">{rwx(g.b)}</div>
        </div>
      ))}
    </div>
  );
}

function CheckView({ s, files }: { s: TraceStep<CheckState>; files: SimFile[] }) {
  const f = files.find((x) => x.name === s.state.file);
  const d = s.state.decision;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <Badge tone="accent">{s.state.user}</Badge><span>wants to <b>{OP_NAME[s.state.op]}</b></span><Badge tone="violet">{s.state.file}</Badge>
        {f && <span className="text-xs text-muted">owner {f.owner} · group {f.group}</span>}
      </div>
      {f && <ModeBits mode={f.mode} cls={s.state.stage >= 1 ? d?.matchedClass : undefined} />}
      {s.state.stage === 2 && d && <div className={`inline-block rounded-xl border-2 px-4 py-2 font-bold ${d.granted ? 'border-ok text-ok' : 'border-err text-err'}`}>{d.granted ? 'ACCESS GRANTED' : 'PERMISSION DENIED'}</div>}
    </div>
  );
}

/* ───────────── Stages ───────────── */

function Watch() {
  const { complete } = useModuleCtx();
  const trace = useMemo(() => permissionTrace([
    { user: USERS[1], file: FILES[0], op: 'r' },
    { user: USERS[0], file: FILES[3], op: 'w' },
    { user: USERS[1], file: FILES[3], op: 'w' },
    { user: USERS[3], file: FILES[2], op: 'r' },
  ]), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="sec-watch" title="How the kernel checks a permission" subtitle="Exactly one class — owner, group or other — is consulted" steps={trace} onComplete={() => complete('watch')} render={(s) => <CheckView s={s} files={FILES} />} baseMs={1300} />
      <Callout tone="info" title="Surprise in step 2">alice owns notes.md (mode 464 = r-- rw- r--). Even though her group <i>dev</i> may write, she is the owner, so only the owner bits r-- apply: her write is denied while bob's succeeds.</Callout>
    </div>
  );
}

function PermissionManager({ users, setUsers, files, setFiles }: { users: SimUser[]; setUsers: (u: SimUser[]) => void; files: SimFile[]; setFiles: (f: SimFile[]) => void }) {
  const { experiment } = useModuleCtx();
  const [sel, setSel] = useState<{ u: number; f: number; op: Op } | null>({ u: 1, f: 0, op: 'r' });
  const [modeText, setModeText] = useState<Record<number, string>>({});
  const [uName, setUName] = useState('carol');
  const [uGroups, setUGroups] = useState('staff');
  const [fName, setFName] = useState('data.csv');
  const [err, setErr] = useState<string | null>(null);
  const decision = sel && users[sel.u] && files[sel.f] ? checkAccess(users[sel.u], files[sel.f], sel.op) : null;
  const groups = [...new Set(users.flatMap((u) => u.groups))];
  return (
    <Card kicker="Permission management simulator" title="Users, groups and rwx bits">
      <div className="overflow-x-auto">
        <table className="table-kv text-xs">
          <thead><tr><th>File</th><th>Owner</th><th>Group</th><th>Mode</th>{users.map((u) => <th key={u.name} className="text-center">{u.name}{u.isRoot ? ' (root)' : ''}</th>)}</tr></thead>
          <tbody>
            {files.map((f, fi) => (
              <tr key={f.name}>
                <td className="font-mono">{f.name}</td>
                <td><Select label="" ariaLabel={`owner of ${f.name}`} value={f.owner} onChange={(v) => setFiles(files.map((x, k) => (k === fi ? { ...x, owner: v } : x)))} options={users.map((u) => ({ value: u.name, label: u.name }))} className="w-24" /></td>
                <td><Select label="" ariaLabel={`group of ${f.name}`} value={f.group} onChange={(v) => setFiles(files.map((x, k) => (k === fi ? { ...x, group: v } : x)))} options={groups.map((g) => ({ value: g, label: g }))} className="w-24" /></td>
                <td>
                  <input aria-label={`mode of ${f.name}`} className="input w-28 px-1 py-0.5 font-mono text-xs" value={modeText[fi] ?? f.mode.toString(8).padStart(3, '0')} onChange={(e) => { setModeText({ ...modeText, [fi]: e.target.value }); const m = parseMode(e.target.value); if (m !== null) { setFiles(files.map((x, k) => (k === fi ? { ...x, mode: m } : x))); experiment('permissions'); } }} />
                  {modeText[fi] !== undefined && parseMode(modeText[fi]) === null && <div className="text-[10px] text-err">use 640 or rw-r-----</div>}
                </td>
                {users.map((u, ui) => (
                  <td key={u.name} className="text-center">
                    {OPS.map((op) => { const d = checkAccess(u, f, op); const isSel = sel?.u === ui && sel.f === fi && sel.op === op; return <button key={op} onClick={() => setSel({ u: ui, f: fi, op })} className={`mx-0.5 w-5 rounded font-mono ${d.granted ? 'bg-ok/20 text-ok' : 'bg-err/15 text-err'} ${isSel ? 'ring-2 ring-accent' : ''}`} aria-label={`${u.name} ${OP_NAME[op]} ${f.name}: ${d.granted ? 'allowed' : 'denied'}`}>{d.granted ? op : '·'}</button>; })}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {decision && <div className="mt-3"><Callout tone={decision.granted ? 'ok' : 'err'} title={decision.granted ? 'Granted' : 'Denied'}><ol className="list-decimal space-y-0.5 pl-4">{decision.reasons.map((r, i) => <li key={i}>{r}</li>)}</ol></Callout></div>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <TextField label="New user" value={uName} onChange={setUName} className="w-28" />
        <TextField label="Groups (comma)" value={uGroups} onChange={setUGroups} className="w-36" />
        <button className="btn-ghost text-xs" disabled={users.length >= 7} onClick={() => { const n = uName.trim(); if (!/^[a-z][a-z0-9_-]{0,15}$/.test(n)) return setErr('User names: lowercase letters/digits, starting with a letter.'); if (users.some((u) => u.name === n)) return setErr('User exists.'); setErr(null); setUsers([...users, { name: n, groups: uGroups.split(',').map((g) => g.trim()).filter(Boolean) }]); }}>+ User</button>
        <TextField label="New file" value={fName} onChange={setFName} className="w-28" />
        <button className="btn-ghost text-xs" disabled={files.length >= 8} onClick={() => { const n = fName.trim(); if (!/^[\w.-]{1,24}$/.test(n)) return setErr('Invalid file name.'); if (files.some((f) => f.name === n)) return setErr('File exists.'); setErr(null); setFiles([...files, { name: n, owner: users[0].name, group: users[0].groups[0] ?? 'users', mode: 0o644 }]); }}>+ File</button>
      </div>
      <div className="mt-2"><ErrorList errors={err} /></div>
    </Card>
  );
}

const DEFAULT_MATRIX: AccessMatrix = {
  domains: ['D1 (user)', 'D2 (admin)', 'D3 (backup)'],
  objects: ['F1', 'F2', 'Printer'],
  cells: { 'D1 (user)|F1': ['read'], 'D1 (user)|Printer': ['write'], 'D2 (admin)|F1': ['read', 'write', 'owner'], 'D2 (admin)|F2': ['read', 'write', 'owner'], 'D2 (admin)|Printer': ['write'], 'D3 (backup)|F1': ['read'], 'D3 (backup)|F2': ['read'] },
};

function MatrixLab() {
  const { experiment } = useModuleCtx();
  const [m, setM] = useState<AccessMatrix>(DEFAULT_MATRIX);
  const [q, setQ] = useState({ d: DEFAULT_MATRIX.domains[0], o: 'F2', r: 'read' as Right });
  const [view, setView] = useState<string>('F1');
  const toggle = (d: string, o: string, r: Right) => {
    const k = `${d}|${o}`;
    const cur = m.cells[k] ?? [];
    setM({ ...m, cells: { ...m.cells, [k]: cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r] } });
    experiment('access-matrix');
  };
  const res = matrixCheck(m, q.d, q.o, q.r);
  return (
    <Card kicker="Access control matrix" title="Domains × objects → rights">
      <div className="overflow-x-auto">
        <table className="table-kv text-xs">
          <thead><tr><th>Domain \ Object</th>{m.objects.map((o) => <th key={o}>{o}</th>)}</tr></thead>
          <tbody>{m.domains.map((d) => <tr key={d}><td className="font-semibold">{d}</td>{m.objects.map((o) => <td key={o}><div className="flex flex-wrap gap-0.5">{RIGHTS.map((r) => { const on = (m.cells[`${d}|${o}`] ?? []).includes(r); return <button key={r} onClick={() => toggle(d, o, r)} className={`rounded px-1 text-[10px] ${on ? 'bg-accent/25 text-accent' : 'text-faint hover:text-muted'}`} aria-pressed={on}>{r}</button>; })}</div></td>)}</tr>)}</tbody>
        </table>
      </div>
      <div className="mt-3 grid gap-4 md:grid-cols-2">
        <div>
          <div className="flex flex-wrap items-end gap-2">
            <Select label="Domain" value={q.d} onChange={(d) => setQ({ ...q, d })} options={m.domains.map((d) => ({ value: d, label: d }))} className="w-36" />
            <Select label="Object" value={q.o} onChange={(o) => setQ({ ...q, o })} options={m.objects.map((o) => ({ value: o, label: o }))} className="w-28" />
            <Select label="Right" value={q.r} onChange={(r) => setQ({ ...q, r })} options={RIGHTS.map((r) => ({ value: r, label: r }))} className="w-28" />
          </div>
          <div className="mt-2"><Callout tone={res.granted ? 'ok' : 'err'}>{res.reason}</Callout></div>
        </div>
        <div className="space-y-2 text-sm">
          <Select label="Show lists for" value={view} onChange={setView} options={[...m.objects.map((o) => ({ value: o, label: `ACL of ${o}` })), ...m.domains.map((d) => ({ value: d, label: `Capabilities of ${d}` }))]} className="w-56" />
          {m.objects.includes(view)
            ? <ul className="font-mono text-xs">{aclFor(m, view).map((e) => <li key={e.domain}>{e.domain}: {'{'}{e.rights.join(', ')}{'}'}</li>)}</ul>
            : <ul className="font-mono text-xs">{capabilitiesFor(m, view).map((e) => <li key={e.object}>{e.object}: {'{'}{e.rights.join(', ')}{'}'}</li>)}</ul>}
          <p className="text-xs text-muted">An ACL is one column of the matrix stored with the object; a capability list is one row stored with the domain.</p>
        </div>
      </div>
    </Card>
  );
}

function Experiment(p: { users: SimUser[]; setUsers: (u: SimUser[]) => void; files: SimFile[]; setFiles: (f: SimFile[]) => void }) {
  return <div className="space-y-5"><PermissionManager {...p} /><MatrixLab /></div>;
}

function Code({ users, files }: { users: SimUser[]; files: SimFile[] }) {
  const { complete } = useModuleCtx();
  const [u, setU] = useState(users[1]?.name ?? users[0].name);
  const [f, setF] = useState(files[0].name);
  const [op, setOp] = useState<Op>('w');
  const user = users.find((x) => x.name === u) ?? users[0];
  const file = files.find((x) => x.name === f) ?? files[0];
  const trace = useMemo(() => permissionTrace([{ user, file, op }]), [user, file, op]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Select label="User" value={user.name} onChange={setU} options={users.map((x) => ({ value: x.name, label: x.name }))} className="w-28" />
        <Select label="File" value={file.name} onChange={setF} options={files.map((x) => ({ value: x.name, label: x.name }))} className="w-32" />
        <Select label="Operation" value={op} onChange={setOp} options={OPS.map((o) => ({ value: o, label: OP_NAME[o] }))} className="w-28" />
      </div>
      <ExecutionStudio key={`${user.name}${file.name}${op}${file.mode}`} title="Kernel permission check" steps={trace} pseudocode={PSEUDO} c={CODE.fundamentals.c} python={CODE.fundamentals.python} onComplete={() => complete('code')} center={(s) => <CheckView s={s} files={files} />} />
      <p className="text-xs text-muted">The C/Python tabs show the system-call path that leads into this check; the decision logic above is the simulator's real permission engine.</p>
    </div>
  );
}

const SCENARIOS: { title: string; user: SimUser; file: SimFile; op: Op }[] = [
  { title: 'A script without the execute bit', user: { name: 'bob', groups: ['dev'] }, file: { name: 'deploy.sh', owner: 'bob', group: 'dev', mode: 0o644 }, op: 'x' },
  { title: 'Group member, but owner bits are stricter', user: { name: 'alice', groups: ['dev'] }, file: { name: 'plan.txt', owner: 'alice', group: 'dev', mode: 0o460 }, op: 'w' },
  { title: 'World-readable private key', user: { name: 'guest', groups: ['guests'] }, file: { name: 'id_rsa', owner: 'alice', group: 'staff', mode: 0o644 }, op: 'r' },
  { title: 'Root reading a 000 file', user: { name: 'root', groups: ['root'], isRoot: true }, file: { name: 'locked.db', owner: 'alice', group: 'staff', mode: 0o000 }, op: 'r' },
  { title: 'Root executing a file with no x bits', user: { name: 'root', groups: ['root'], isRoot: true }, file: { name: 'data.bin', owner: 'alice', group: 'staff', mode: 0o666 }, op: 'x' },
  { title: 'Other user, other bits', user: { name: 'carol', groups: ['ops'] }, file: { name: 'log.txt', owner: 'bob', group: 'dev', mode: 0o604 }, op: 'r' },
];

function Analyze() {
  const { experiment } = useModuleCtx();
  const [guess, setGuess] = useState<Record<number, boolean>>({});
  const [show, setShow] = useState(false);
  const results = SCENARIOS.map((s) => checkAccess(s.user, s.file, s.op));
  const answered = Object.keys(guess).length;
  const correct = SCENARIOS.filter((_, i) => guess[i] !== undefined && guess[i] === results[i].granted).length;
  return (
    <div className="space-y-5">
      <Card kicker="Permission error scenarios" title="Predict: granted or denied?" actions={<Toggle label="Reveal all" checked={show} onChange={setShow} />}>
        <div className="grid gap-3 md:grid-cols-2">
          {SCENARIOS.map((s, i) => {
            const r = results[i];
            const revealed = show || guess[i] !== undefined;
            return (
              <div key={s.title} className="rounded-xl border border-line bg-card p-3 text-sm">
                <div className="font-semibold">{s.title}</div>
                <p className="mt-1 font-mono text-xs text-muted">{s.user.name}{s.user.isRoot ? ' (uid 0)' : ` [${s.user.groups.join(',')}]`} → {OP_NAME[s.op]} {s.file.name} · {s.file.owner}:{s.file.group} {s.file.mode.toString(8).padStart(3, '0')}</p>
                <div className="mt-2 flex gap-2">
                  {[true, false].map((g) => <button key={String(g)} className={`btn-ghost px-2 py-1 text-xs ${guess[i] === g ? (g === r.granted ? 'border-ok text-ok' : 'border-err text-err') : ''}`} onClick={() => { setGuess({ ...guess, [i]: g }); experiment('scenarios'); }}>{g ? 'Granted' : 'Denied'}</button>)}
                </div>
                {revealed && <p className={`mt-2 text-xs ${r.granted ? 'text-ok' : 'text-err'}`}>{r.reasons.slice(1).join(' ')}</p>}
              </div>
            );
          })}
        </div>
        {answered > 0 && <p className="mt-3 text-sm">You predicted {correct} of {answered} correctly.</p>}
      </Card>
      <Card kicker="Principles" title="Protection vs security">
        <table className="table-kv text-xs">
          <thead><tr><th>Principle</th><th>Meaning</th><th>OS mechanism</th></tr></thead>
          <tbody>
            <tr><td>Least privilege</td><td>Grant only the rights needed</td><td>Drop root after binding a port; sudo for single commands</td></tr>
            <tr><td>Authentication</td><td>Prove who you are</td><td>Salted password hashes, keys, MFA</td></tr>
            <tr><td>Authorization</td><td>Decide what you may do</td><td>Permission bits, ACLs, capabilities</td></tr>
            <tr><td>Privilege separation</td><td>Split a program into parts with different rights</td><td>User/kernel mode; separate service accounts</td></tr>
            <tr><td>Audit</td><td>Record security-relevant events</td><td>System logs, audit daemons</td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function SecurityPage() {
  const [users, setUsers] = useState<SimUser[]>(USERS);
  const [files, setFiles] = useState<SimFile[]>(FILES);
  return <ModuleLayout module="security" watch={<Watch />} experiment={<Experiment users={users} setUsers={setUsers} files={files} setFiles={setFiles} />} code={<Code users={users} files={files} />} analyze={<Analyze />} />;
}
