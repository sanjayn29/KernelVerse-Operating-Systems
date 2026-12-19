import { Dices, Plus, Trash2 } from 'lucide-react';
import { LIMITS, type Proc } from '@/engines/scheduling';
import { colorFor } from '@/utils/colors';

export function ProcessEditor({ procs, onChange, onRandom, showPriority, showQueue }: { procs: Proc[]; onChange: (p: Proc[]) => void; onRandom: () => void; showPriority: boolean; showQueue: boolean }) {
  const order = procs.map((p) => p.id);
  const set = (i: number, patch: Partial<Proc>) => onChange(procs.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const num = (v: string) => (v === '' ? NaN : Number(v));
  const add = () => {
    let n = procs.length + 1;
    while (procs.some((p) => p.id === `P${n}`)) n++;
    onChange([...procs, { id: `P${n}`, arrival: 0, burst: 3, priority: 1, queue: 1 }]);
  };
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="table-kv min-w-[420px]">
          <thead>
            <tr>
              <th>Process</th>
              <th>Arrival</th>
              <th>Burst</th>
              {showPriority && <th title="Lower number = higher priority">Priority</th>}
              {showQueue && <th title="0 system · 1 interactive · 2 batch">Queue</th>}
              <th className="w-8"><span className="sr-only">Delete</span></th>
            </tr>
          </thead>
          <tbody>
            {procs.map((p, i) => (
              <tr key={i}>
                <td>
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 shrink-0 rounded" style={{ background: colorFor(p.id, order) }} />
                    <input aria-label={`Process ${i + 1} ID`} className="input w-16 py-1 font-mono" value={p.id} maxLength={4} onChange={(e) => set(i, { id: e.target.value.trim() })} />
                  </div>
                </td>
                <td><input aria-label={`${p.id} arrival time`} type="number" min={0} max={LIMITS.maxArrival} className="input w-20 py-1 font-mono" value={Number.isFinite(p.arrival) ? p.arrival : ''} onChange={(e) => set(i, { arrival: num(e.target.value) })} /></td>
                <td><input aria-label={`${p.id} burst time`} type="number" min={1} max={LIMITS.maxBurst} className="input w-20 py-1 font-mono" value={Number.isFinite(p.burst) ? p.burst : ''} onChange={(e) => set(i, { burst: num(e.target.value) })} /></td>
                {showPriority && <td><input aria-label={`${p.id} priority`} type="number" min={0} max={LIMITS.maxPriority} className="input w-20 py-1 font-mono" value={Number.isFinite(p.priority) ? p.priority : ''} onChange={(e) => set(i, { priority: num(e.target.value) })} /></td>}
                {showQueue && (
                  <td>
                    <select aria-label={`${p.id} queue level`} className="input w-28 py-1" value={p.queue} onChange={(e) => set(i, { queue: Number(e.target.value) })}>
                      <option value={0}>0 · system</option>
                      <option value={1}>1 · interactive</option>
                      <option value={2}>2 · batch</option>
                    </select>
                  </td>
                )}
                <td><button className="icon-btn h-8 w-8 hover:text-err" onClick={() => onChange(procs.filter((_, k) => k !== i))} aria-label={`Delete ${p.id}`}><Trash2 size={15} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={add} disabled={procs.length >= LIMITS.maxProcesses}><Plus size={15} /> Add process</button>
        <button className="btn-ghost" onClick={onRandom}><Dices size={15} /> Random (seeded)</button>
      </div>
    </div>
  );
}
