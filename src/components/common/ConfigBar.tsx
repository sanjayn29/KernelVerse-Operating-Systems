import { FolderOpen, Save, Upload } from 'lucide-react';
import { useState } from 'react';
import { useProgress } from '@/stores/progress';
import { downloadJSON, readJSONFile } from '@/utils/export';

/** Save / reload experiment configurations (locally or as JSON files). */
export function ConfigBar<T>({ kind, data, onLoad, validate }: { kind: string; data: T; onLoad: (d: T) => void; validate: (d: unknown) => d is T }) {
  const configs = useProgress((p) => p.configs).filter((c) => c.kind === kind);
  const save = useProgress((p) => p.saveConfig);
  const [msg, setMsg] = useState<string | null>(null);
  const flash = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2500);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button className="btn-ghost py-1.5" onClick={() => { save({ name: `${kind} · ${new Date().toLocaleString()}`, kind, data }); flash('Saved to this browser.'); }}><Save size={14} /> Save config</button>
      {configs.length > 0 && (
        <select className="input w-auto py-1.5" aria-label="Load a saved configuration" value="" onChange={(e) => { const c = configs.find((x) => x.id === e.target.value); if (c && validate(c.data)) { onLoad(c.data); flash('Configuration loaded.'); } }}>
          <option value="">Load saved…</option>
          {configs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}
      <button className="btn-ghost py-1.5" onClick={() => downloadJSON(`kernelverse-${kind}.json`, { kind, version: 1, data })}><FolderOpen size={14} /> Export JSON</button>
      <button className="btn-ghost py-1.5" onClick={async () => {
        try {
          const f = (await readJSONFile()) as { kind?: string; data?: unknown };
          if (f?.kind !== kind || !validate(f.data)) throw new Error(`This file is not a valid ${kind} configuration.`);
          onLoad(f.data);
          flash('Configuration imported.');
        } catch (e) {
          flash(e instanceof Error ? e.message : 'Import failed.');
        }
      }}><Upload size={14} /> Import JSON</button>
      {msg && <span className="text-xs text-accent" role="status">{msg}</span>}
    </div>
  );
}
