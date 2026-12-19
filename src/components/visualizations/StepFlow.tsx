/** Horizontal/vertical chain of stages with the active one highlighted. */
export function StepFlow({ stages, active, vertical = false }: { stages: { id: string; label: string }[]; active: number; vertical?: boolean }) {
  return (
    <ol className={`flex gap-2 ${vertical ? 'flex-col' : 'flex-wrap items-center'}`}>
      {stages.map((s, i) => (
        <li key={s.id} className="flex items-center gap-2">
          <span className={`rounded-xl border px-3 py-2 text-sm font-medium transition-all duration-300 ${i === active ? 'border-accent bg-accent/15 text-accent shadow-glow' : i < active ? 'border-ok/50 text-ok' : 'border-line text-muted'}`}>{s.label}</span>
          {i < stages.length - 1 && !vertical && <span className={`h-[2px] w-5 ${i < active ? 'bg-ok' : 'bg-line'}`} />}
        </li>
      ))}
    </ol>
  );
}
