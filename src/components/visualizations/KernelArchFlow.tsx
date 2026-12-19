import { Background, ReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useState } from 'react';
import { prefersReducedMotion, useSettings } from '@/stores/settings';

export type KernelKind = 'monolithic' | 'microkernel' | 'hybrid';

const DATA: Record<KernelKind, { nodes: { id: string; label: string; x: number; y: number; kernel: boolean }[]; path: string[]; notes: string[]; switches: number }> = {
  monolithic: {
    nodes: [
      { id: 'app', label: 'Application', x: 150, y: 0, kernel: false },
      { id: 'sci', label: 'System call interface', x: 150, y: 90, kernel: true },
      { id: 'fs', label: 'File system', x: 20, y: 180, kernel: true },
      { id: 'sch', label: 'Scheduler', x: 150, y: 180, kernel: true },
      { id: 'mm', label: 'Memory mgr', x: 280, y: 180, kernel: true },
      { id: 'drv', label: 'Disk driver', x: 20, y: 270, kernel: true },
      { id: 'hw', label: 'Hardware', x: 150, y: 360, kernel: false },
    ],
    path: ['app', 'sci', 'fs', 'drv', 'hw'],
    notes: ['One trap into the kernel', 'File system calls the driver with a plain function call', 'Driver programs the disk'],
    switches: 2,
  },
  microkernel: {
    nodes: [
      { id: 'app', label: 'Application', x: 10, y: 0, kernel: false },
      { id: 'fs', label: 'File server (user)', x: 160, y: 0, kernel: false },
      { id: 'drv', label: 'Disk driver (user)', x: 310, y: 0, kernel: false },
      { id: 'mk', label: 'Microkernel: IPC · scheduling · basic MM', x: 120, y: 170, kernel: true },
      { id: 'hw', label: 'Hardware', x: 160, y: 330, kernel: false },
    ],
    path: ['app', 'mk', 'fs', 'mk', 'drv', 'mk', 'hw'],
    notes: ['App sends an IPC message via the microkernel', 'Microkernel delivers it to the user-space file server', 'File server messages the user-space driver', 'Only the tiny kernel touches hardware mappings'],
    switches: 6,
  },
  hybrid: {
    nodes: [
      { id: 'app', label: 'Application', x: 40, y: 0, kernel: false },
      { id: 'svc', label: 'User-mode services', x: 260, y: 0, kernel: false },
      { id: 'exec', label: 'Executive: I/O mgr · FS · VM', x: 120, y: 120, kernel: true },
      { id: 'kern', label: 'Kernel core + HAL', x: 120, y: 230, kernel: true },
      { id: 'drv', label: 'Drivers', x: 300, y: 230, kernel: true },
      { id: 'hw', label: 'Hardware', x: 150, y: 350, kernel: false },
    ],
    path: ['app', 'exec', 'drv', 'hw'],
    notes: ['Trap into the executive (kernel mode)', 'I/O manager passes an I/O request packet to the driver', 'Some subsystems still live in user mode'],
    switches: 2,
  },
};

export function KernelArchFlow({ kind }: { kind: KernelKind }) {
  const d = DATA[kind];
  const theme = useSettings((s) => s.theme);
  const [step, setStep] = useState(-1);
  useEffect(() => {
    setStep(-1);
  }, [kind]);
  useEffect(() => {
    if (step < 0 || step >= d.path.length - 1) return;
    const id = setTimeout(() => setStep((s) => s + 1), prefersReducedMotion() ? 50 : 800);
    return () => clearTimeout(id);
  }, [step, d.path.length]);
  const activeEdges = useMemo(() => new Set(d.path.slice(0, Math.max(0, step + 1)).map((n, i, arr) => (i ? `${arr[i - 1]}>${n}` : '')).filter(Boolean)), [d.path, step]);
  const nodes: Node[] = d.nodes.map((n) => ({
    id: n.id,
    position: { x: n.x, y: n.y },
    data: { label: n.label },
    draggable: true,
    style: { background: 'var(--kv-card)', color: 'var(--kv-text)', fontSize: 12, borderRadius: 10, width: n.id === 'mk' ? 260 : 130, border: `1.5px solid ${d.path[step] === n.id ? 'var(--kv-accent)' : n.kernel ? 'var(--kv-accent2)' : 'var(--kv-border)'}`, boxShadow: d.path[step] === n.id ? 'var(--kv-glow)' : undefined },
  }));
  const edgeSet = new Map<string, Edge>();
  d.path.forEach((n, i) => {
    if (!i) return;
    const a = d.path[i - 1];
    const id = `${a}>${n}`;
    if (!edgeSet.has(id)) edgeSet.set(id, { id, source: a, target: n, animated: activeEdges.has(id), style: { stroke: activeEdges.has(id) ? 'var(--kv-accent)' : 'var(--kv-border)', strokeWidth: 2 } });
  });
  return (
    <div>
      <div className="h-[420px] overflow-hidden rounded-xl border border-line bg-bg2">
        <ReactFlow key={kind + theme} nodes={nodes} edges={[...edgeSet.values()]} fitView proOptions={{ hideAttribution: true }} nodesConnectable={false}>
          <Background color="var(--kv-border)" gap={24} />
        </ReactFlow>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={() => setStep(0)}>Animate “read a file”</button>
        <span className="text-sm text-muted">Mode switches / message hops: <b className="font-mono text-fg">{d.switches}</b></span>
        <span className="text-xs text-faint">Violet border = runs in kernel mode. Nodes are draggable.</span>
      </div>
      <ul className="mt-2 list-disc pl-5 text-sm text-muted">{d.notes.map((n) => <li key={n}>{n}</li>)}</ul>
    </div>
  );
}
