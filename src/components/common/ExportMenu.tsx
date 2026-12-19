import { Download } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface ExportAction {
  label: string;
  run: () => void | Promise<void>;
}

export function ExportMenu({ actions, label = 'Export' }: { actions: ExportAction[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button type="button" className="btn-ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} disabled={busy}>
        <Download size={15} /> {busy ? 'Exporting…' : label}
      </button>
      {open && (
        <div role="menu" className="card absolute right-0 z-30 mt-1 min-w-52 p-1">
          {actions.map((a) => (
            <button
              key={a.label}
              role="menuitem"
              type="button"
              className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-card2"
              onClick={async () => {
                setOpen(false);
                setBusy(true);
                try {
                  await a.run();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
