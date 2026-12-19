import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ModuleLayout } from '@/components/layout/ModuleLayout';
import { useModuleCtx } from '@/components/layout/moduleContext';
import { ConceptTheater } from '@/components/concept-theater/ConceptTheater';
import { ExecutionStudio } from '@/components/code-editor/ExecutionStudio';
import { Badge, Callout, Card, ErrorList, NumberField, ProgressBar, Segmented, Stat, TextField } from '@/components/common/ui';
import { canStart, coreAssignment, hostUsage, MAX_VCPU_RATIO, validateVm, type Container, type Host, type VirtualMachine } from '@/engines/virtualization';
import { CODE } from '@/content/examples/code';
import { TraceRecorder, type TraceStep } from '@/types/trace';
import { fmt, pct } from '@/utils/format';

const PSEUDO = ['for each VM start request:', '    if vm.ram > free host RAM: refuse (no overcommit)', '    if (running vCPUs + vm.vcpus) / cores > 4: refuse', '    map guest-physical memory; create vCPU threads', '    schedule vCPU threads on physical cores'];

interface LabState { host: Host; vms: VirtualMachine[] }

/** Tries to start each VM in order using the real admission rules and records the outcome. */
function startupTrace(host: Host, vms0: VirtualMachine[]) {
  const rec = new TraceRecorder<LabState>();
  let vms = vms0.map((v) => ({ ...v, running: false }));
  rec.push({ time: 0, state: { host, vms }, decision: 'Host ready', explanation: `Type ${host.type} hypervisor on ${host.cores} cores / ${host.ramGB} GB. ${host.hypervisorRamGB} GB reserved for the hypervisor${host.type === 2 ? ` and ${host.hostOsRamGB} GB for the host OS` : ''}.`, line: 1 });
  for (const vm of vms0) {
    const r = canStart(host, vms, vm.id);
    const line = r.ok ? 4 : r.reason.includes('RAM') ? 2 : 3;
    if (r.ok) vms = vms.map((v) => (v.id === vm.id ? { ...v, running: true } : v));
    rec.push({ time: rec.length, state: { host, vms }, decision: r.ok ? `Start ${vm.name}` : `Refuse ${vm.name}`, explanation: r.reason, active: [vm.id], line });
    if (r.ok) rec.push({ time: rec.length, state: { host, vms }, decision: 'Schedule vCPUs', explanation: `vCPUs now running: ${hostUsage(host, vms).runningVcpus} on ${host.cores} cores (${fmt(hostUsage(host, vms).cpuOvercommit)}:1).`, active: [vm.id], line: 5 });
  }
  return rec.done();
}

function HostView({ host, vms, containers = [], active }: { host: Host; vms: VirtualMachine[]; containers?: Container[]; active?: string[] }) {
  const u = hostUsage(host, vms, containers);
  const cores = coreAssignment(host, vms);
  const seg = (gb: number, cls: string, label: string) => gb > 0 && <div className={`flex items-center justify-center overflow-hidden text-[10px] text-[#06101c] ${cls}`} style={{ width: `${(100 * gb) / host.ramGB}%` }} title={`${label}: ${gb} GB`}>{(100 * gb) / host.ramGB > 8 ? label : ''}</div>;
  return (
    <div className="space-y-3">
      <div>
        <div className="kicker mb-1">Host RAM · {host.ramGB} GB</div>
        <div className="flex h-8 overflow-hidden rounded-lg border border-line">
          {seg(host.hypervisorRamGB, 'bg-accent2', 'hypervisor')}
          {host.type === 2 && seg(host.hostOsRamGB, 'bg-warn', 'host OS')}
          {vms.filter((v) => v.running).map((v) => <div key={v.id} className={`flex items-center justify-center border-l border-bg text-[10px] text-[#06101c] ${active?.includes(v.id) ? 'bg-white' : 'bg-accent'}`} style={{ width: `${(100 * v.ramGB) / host.ramGB}%` }} title={`${v.name}: ${v.ramGB} GB`}>{v.name}</div>)}
          {seg(u.containerRam, 'bg-ok', 'containers')}
        </div>
        <div className="mt-1 text-xs text-muted">Free: {fmt(u.freeRam)} GB</div>
      </div>
      <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(host.cores, 8)}, minmax(0, 1fr))` }}>
        {cores.map((c) => (
          <div key={c.core} className={`rounded-lg border p-1 text-center ${c.vcpus.length > 1 ? 'border-warn' : c.vcpus.length ? 'border-accent' : 'border-line'}`}>
            <div className="kicker">core {c.core}</div>
            {c.vcpus.length ? c.vcpus.map((v) => <div key={v} className="truncate font-mono text-[9px]">{v}</div>) : <div className="text-[9px] text-faint">idle</div>}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">{vms.map((v) => <Badge key={v.id} tone={v.running ? 'ok' : 'default'}>{v.name} · {v.vcpus} vCPU · {v.ramGB} GB · {v.running ? 'running' : 'stopped'}</Badge>)}</div>
      {u.warnings.map((w) => <Callout key={w} tone="warn">{w}</Callout>)}
    </div>
  );
}

const DEFAULT_HOST: Host = { cores: 4, ramGB: 16, hypervisorRamGB: 1, type: 1, hostOsRamGB: 3 };
const DEFAULT_VMS: VirtualMachine[] = [
  { id: 'vm1', name: 'web', os: 'Linux', vcpus: 2, ramGB: 4, running: false },
  { id: 'vm2', name: 'db', os: 'Linux', vcpus: 4, ramGB: 8, running: false },
  { id: 'vm3', name: 'win', os: 'Windows', vcpus: 2, ramGB: 6, running: false },
];

function Watch() {
  const { complete } = useModuleCtx();
  const t1 = useMemo(() => startupTrace(DEFAULT_HOST, DEFAULT_VMS), []);
  const t2 = useMemo(() => startupTrace({ ...DEFAULT_HOST, type: 2 }, DEFAULT_VMS), []);
  return (
    <div className="space-y-5">
      <ConceptTheater id="virt-t1" title="Type 1 (bare-metal) hypervisor" subtitle="Starting web, db and win on a 4-core / 16 GB host" steps={t1} onComplete={() => complete('watch')} render={(s) => <HostView host={s.state.host} vms={s.state.vms} active={s.active} />} baseMs={1300} />
      <ConceptTheater id="virt-t2" title="Type 2 (hosted) hypervisor" subtitle="Same VMs — the host OS now takes 3 GB" steps={t2} onComplete={() => complete('watch')} render={(s) => <HostView host={s.state.host} vms={s.state.vms} active={s.active} />} baseMs={1300} />
    </div>
  );
}

function VmLab({ host, setHost, vms, setVms }: { host: Host; setHost: (h: Host) => void; vms: VirtualMachine[]; setVms: (v: VirtualMachine[]) => void }) {
  const { experiment } = useModuleCtx();
  const [draft, setDraft] = useState({ name: 'test', os: 'Linux', vcpus: 1, ramGB: 2 });
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [containers, setContainers] = useState<Container[]>([]);
  const u = hostUsage(host, vms, containers);
  const setH = (k: keyof Host) => (n: number) => {
    const next = { ...host, [k]: n } as Host;
    const reserved = next.hypervisorRamGB + (next.type === 2 ? next.hostOsRamGB : 0);
    if (next.cores < 1 || next.cores > 64 || next.ramGB < 1 || next.ramGB > 1024 || reserved >= next.ramGB) { setErrors(['Host: 1–64 cores, 1–1024 GB, and reserved RAM must be less than total RAM.']); return; }
    setErrors([]);
    // Stop VMs that no longer fit.
    setHost(next);
    setVms(vms.map((v) => ({ ...v, running: false })));
    setMsg({ ok: true, text: 'Host reconfigured — all VMs were stopped.' });
  };
  return (
    <Card kicker="Virtual machine lab" title="Create, start and stop VMs on a simulated host" actions={<Segmented label="Hypervisor" value={String(host.type) as '1' | '2'} onChange={(t) => { setHost({ ...host, type: +t as 1 | 2 }); setVms(vms.map((v) => ({ ...v, running: false }))); }} options={[{ value: '1', label: 'Type 1' }, { value: '2', label: 'Type 2' }]} />}>
      <div className="flex flex-wrap items-end gap-3">
        <NumberField label="Cores" value={host.cores} min={1} max={64} onChange={setH('cores')} className="w-24" />
        <NumberField label="RAM" suffix="GB" value={host.ramGB} min={1} max={1024} onChange={setH('ramGB')} className="w-28" />
        <NumberField label="Hypervisor RAM" suffix="GB" value={host.hypervisorRamGB} min={0} onChange={setH('hypervisorRamGB')} className="w-36" />
        {host.type === 2 && <NumberField label="Host OS RAM" suffix="GB" value={host.hostOsRamGB} min={0} onChange={setH('hostOsRamGB')} className="w-32" />}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <TextField label="VM name" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} className="w-28" />
        <TextField label="Guest OS" value={draft.os} onChange={(os) => setDraft({ ...draft, os })} className="w-28" mono={false} />
        <NumberField label="vCPUs" value={draft.vcpus} min={1} onChange={(vcpus) => setDraft({ ...draft, vcpus })} className="w-24" />
        <NumberField label="RAM" suffix="GB" value={draft.ramGB} min={1} onChange={(ramGB) => setDraft({ ...draft, ramGB })} className="w-28" />
        <button className="btn-primary" disabled={vms.length >= 8} onClick={() => { const vm = { id: `vm${Date.now()}`, ...draft, name: draft.name.trim() }; const e = validateVm(host, vms, vm); setErrors(e); if (!e.length) { setVms([...vms, { ...vm, running: false }]); setMsg({ ok: true, text: `${vm.name} created (stopped).` }); experiment('vm-lab'); } }}>Create VM</button>
        <button className="btn-ghost text-xs" disabled={containers.length >= 10} onClick={() => { setContainers([...containers, { id: `c${containers.length + 1}`, name: `app${containers.length + 1}`, ramGB: 0.5, cpuShares: 512, running: true }]); experiment('vm-lab'); }}>+ Container (0.5 GB)</button>
        {containers.length > 0 && <button className="btn-ghost text-xs" onClick={() => setContainers([])}>Remove containers</button>}
      </div>
      <div className="mt-2"><ErrorList errors={errors} /></div>
      <div className="mt-3 flex flex-wrap gap-2">
        {vms.map((v) => (
          <div key={v.id} className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs">
            <span className="font-mono">{v.name}</span>
            {v.running
              ? <button className="btn-ghost px-1.5 py-0.5 text-xs" onClick={() => { setVms(vms.map((x) => (x.id === v.id ? { ...x, running: false } : x))); setMsg({ ok: true, text: `${v.name} shut down; its ${v.ramGB} GB returned to the host.` }); }}>Stop</button>
              : <button className="btn-ghost px-1.5 py-0.5 text-xs" onClick={() => { const r = canStart(host, vms, v.id, containers); setMsg({ ok: r.ok, text: r.reason }); if (r.ok) setVms(vms.map((x) => (x.id === v.id ? { ...x, running: true } : x))); experiment('vm-lab'); }}>Start</button>}
            {!v.running && <button className="btn-ghost px-1.5 py-0.5 text-xs" aria-label={`delete ${v.name}`} onClick={() => setVms(vms.filter((x) => x.id !== v.id))}>×</button>}
          </div>
        ))}
      </div>
      {msg && <div className="mt-3"><Callout tone={msg.ok ? 'ok' : 'err'}>{msg.text}</Callout></div>}
      <div className="mt-3 grid gap-3 sm:grid-cols-4">
        <Stat label="Running vCPUs" value={u.runningVcpus} hint={`limit ${MAX_VCPU_RATIO * host.cores}`} />
        <Stat label="vCPU : core" value={`${fmt(u.cpuOvercommit)}:1`} tone={u.cpuOvercommit > 1 ? 'warn' : 'ok'} />
        <Stat label="Free RAM" value={`${fmt(u.freeRam)} GB`} />
        <Stat label="Containers" value={containers.length} hint={`${fmt(u.containerRam)} GB`} />
      </div>
      <div className="mt-2"><ProgressBar value={(host.ramGB - u.freeRam) / host.ramGB} label="Host RAM in use" /></div>
      <div className="mt-3"><HostView host={host} vms={vms} containers={containers} /></div>
    </Card>
  );
}

function Code({ host, vms }: { host: Host; vms: VirtualMachine[] }) {
  const { complete } = useModuleCtx();
  const trace = useMemo(() => startupTrace(host, vms), [host, vms]);
  return <ExecutionStudio title="Hypervisor admission control (your host and VMs)" steps={trace} pseudocode={PSEUDO} c={CODE.virt.c} python={CODE.virt.python} onComplete={() => complete('code')} center={(s: TraceStep<LabState>) => <HostView host={s.state.host} vms={s.state.vms} active={s.active} />} />;
}

function Analyze() {
  const { experiment } = useModuleCtx();
  const [hostRam, setHostRam] = useState(64);
  const [appRam, setAppRam] = useState(0.5);
  const [guestOs, setGuestOs] = useState(1.5);
  const [ctrOverhead, setCtrOverhead] = useState(0.05);
  const [vmBoot, setVmBoot] = useState(30);
  const [ctrBoot, setCtrBoot] = useState(1);
  const valid = hostRam > 1 && appRam > 0 && guestOs >= 0 && ctrOverhead >= 0;
  // Pack instances with the real admission rule until the host is full.
  const count = (perInstance: number, asVm: boolean) => {
    const host: Host = { cores: 1024, ramGB: hostRam, hypervisorRamGB: 1, type: 1, hostOsRamGB: 0 };
    let vms: VirtualMachine[] = [];
    const ctrs: Container[] = [];
    for (let i = 0; i < 2000; i++) {
      if (asVm) {
        const vm: VirtualMachine = { id: `v${i}`, name: `v${i}`, os: 'Linux', vcpus: 1, ramGB: perInstance, running: false };
        vms = [...vms, vm];
        if (!canStart(host, vms, vm.id).ok) return i;
        vms = vms.map((v) => (v.id === vm.id ? { ...v, running: true } : v));
      } else {
        if (hostUsage(host, [], ctrs).freeRam < perInstance) return i;
        ctrs.push({ id: `c${i}`, name: `c${i}`, ramGB: perInstance, cpuShares: 1024, running: true });
      }
    }
    return 2000;
  };
  const { vmCount, ctrCount } = useMemo(() => (valid ? { vmCount: count(appRam + guestOs, true), ctrCount: count(appRam + ctrOverhead, false) } : { vmCount: 0, ctrCount: 0 }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [valid, hostRam, appRam, guestOs, ctrOverhead]);
  return (
    <div className="space-y-5">
      <Card kicker="Containers vs VMs" title="Density and startup on the same host">
        <div className="flex flex-wrap items-end gap-3">
          <NumberField label="Host RAM" suffix="GB" value={hostRam} min={2} max={1024} onChange={setHostRam} className="w-28" />
          <NumberField label="App RAM" suffix="GB" step={0.1} value={appRam} min={0.1} onChange={setAppRam} className="w-28" />
          <NumberField label="Guest OS per VM" suffix="GB" step={0.1} value={guestOs} min={0} onChange={setGuestOs} className="w-36" />
          <NumberField label="Overhead per container" suffix="GB" step={0.01} value={ctrOverhead} min={0} onChange={setCtrOverhead} className="w-44" />
          <NumberField label="VM boot" suffix="s" value={vmBoot} min={0} onChange={setVmBoot} className="w-24" />
          <NumberField label="Container start" suffix="s" step={0.1} value={ctrBoot} min={0} onChange={setCtrBoot} className="w-32" />
          <button className="btn-primary" disabled={!valid} onClick={() => experiment('containers')}>Record comparison</button>
        </div>
        {!valid && <div className="mt-2"><ErrorList errors="Enter positive host and app RAM." /></div>}
        {valid && (
          <>
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              <Stat label="VMs that fit" value={vmCount} />
              <Stat label="Containers that fit" value={ctrCount} tone="ok" />
              <Stat label="Density gain" value={vmCount ? `${fmt(ctrCount / vmCount)}×` : '—'} tone="accent" />
              <Stat label="RAM spent on guest OSes" value={pct((vmCount * guestOs) / hostRam)} hint="with VMs" />
            </div>
            <div className="mt-3 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[{ name: 'Instances that fit', VMs: vmCount, Containers: ctrCount }, { name: 'Seconds to start 10', VMs: 10 * vmBoot, Containers: 10 * ctrBoot }]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--kv-border)" />
                  <XAxis dataKey="name" tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <YAxis tick={{ fill: 'var(--kv-muted)', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: 'var(--kv-card)', border: '1px solid var(--kv-border)', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="VMs" fill="#A78BFA" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Containers" fill="#34D399" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-xs text-muted">Counts come from admitting instances one by one with the simulator's rules (1 GB hypervisor reserve, no RAM overcommit; CPU is deliberately not the limiting factor here). Boot times are your inputs, started sequentially.</p>
          </>
        )}
      </Card>
      <Card kicker="Trade-offs" title="Isolation vs efficiency">
        <table className="table-kv text-xs">
          <thead><tr><th></th><th>Virtual machine</th><th>Container</th></tr></thead>
          <tbody>
            <tr><td>Kernel</td><td>Each VM runs its own guest kernel</td><td>All containers share the host kernel</td></tr>
            <tr><td>Isolation</td><td>Strong (hardware virtualization boundary)</td><td>Namespaces + cgroups; a kernel bug affects all</td></tr>
            <tr><td>Different OS</td><td>Yes (Windows guest on Linux host)</td><td>No — same kernel family</td></tr>
            <tr><td>Overhead</td><td>Guest OS memory, boot time</td><td>Small: just the process and its libraries</td></tr>
            <tr><td>CPU virtualization</td><td>Trap-and-emulate / hardware VT-x, AMD-V</td><td>Ordinary processes scheduled by the host</td></tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function VirtualizationPage() {
  const [host, setHost] = useState<Host>(DEFAULT_HOST);
  const [vms, setVms] = useState<VirtualMachine[]>(DEFAULT_VMS);
  return <ModuleLayout module="virtualization" watch={<Watch />} experiment={<VmLab host={host} setHost={setHost} vms={vms} setVms={setVms} />} code={<Code host={host} vms={vms} />} analyze={<Analyze />} />;
}
