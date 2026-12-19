import { AnimatePresence, motion } from 'framer-motion';
import { Cpu } from 'lucide-react';
import type { Proc, SchedState } from '@/engines/scheduling';
import { colorFor } from '@/utils/colors';
import { GanttChart } from '@/components/charts/GanttChart';

function Chip({ id, order, sub, layoutId }: { id: string; order: string[]; sub?: string; layoutId?: string }) {
  return (
    <motion.div layout layoutId={layoutId} initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className="flex flex-col items-center rounded-lg border px-2 py-1 font-mono text-xs font-bold" style={{ borderColor: colorFor(id, order), color: colorFor(id, order), background: `${colorFor(id, order)}18` }}>
      {id}
      {sub && <span className="text-[10px] font-normal text-muted">{sub}</span>}
    </motion.div>
  );
}

function Lane({ title, children, empty }: { title: string; children: React.ReactNode; empty?: string }) {
  return (
    <div className="rounded-xl border border-line bg-card/70 p-2.5">
      <div className="kicker mb-2">{title}</div>
      <div className="flex min-h-[40px] flex-wrap items-center gap-1.5">{children}{empty && <span className="text-xs text-faint">{empty}</span>}</div>
    </div>
  );
}

export function SchedulerStage({ state, procs, algorithmName }: { state: SchedState; procs: Proc[]; algorithmName: string }) {
  const order = procs.map((p) => p.id);
  const burst = Object.fromEntries(procs.map((p) => [p.id, p.burst]));
  const queueNames = ['Q0 · system', 'Q1 · interactive', 'Q2 · batch'];
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-[1fr_180px]">
        <div className="space-y-2">
          <Lane title="Incoming (not yet arrived)" empty={state.notArrived.length ? undefined : 'all arrived'}>
            <AnimatePresence>{state.notArrived.map((id) => <Chip key={id} id={id} order={order} sub={`AT ${procs.find((p) => p.id === id)?.arrival}`} />)}</AnimatePresence>
          </Lane>
          {state.queues ? (
            state.queues.map((q, i) => (
              <Lane key={i} title={`Ready ${algorithmName.includes('Feedback') ? `Q${i}` : queueNames[i]}`} empty={q.length ? undefined : 'empty'}>
                <AnimatePresence>{q.map((id) => <Chip key={id} id={id} layoutId={`sch-${id}`} order={order} sub={`rem ${state.remaining[id]}`} />)}</AnimatePresence>
              </Lane>
            ))
          ) : (
            <Lane title="Ready queue (head → tail)" empty={state.ready.length ? undefined : 'empty'}>
              <AnimatePresence>{state.ready.map((id) => <Chip key={id} id={id} layoutId={`sch-${id}`} order={order} sub={`rem ${state.remaining[id]}`} />)}</AnimatePresence>
            </Lane>
          )}
          <Lane title="Completed" empty={state.completed.length ? undefined : 'none yet'}>
            <AnimatePresence>{state.completed.map((id) => <Chip key={id} id={id} order={order} sub="done" />)}</AnimatePresence>
          </Lane>
        </div>
        <div className={`flex flex-col items-center justify-center rounded-2xl border-2 p-3 transition-shadow ${state.running ? 'border-accent shadow-glow' : state.inContextSwitch ? 'border-warn' : 'border-line'}`} aria-label="CPU">
          <Cpu size={22} className={state.running ? 'text-accent' : 'text-muted'} />
          <div className="kicker mt-1">CPU</div>
          <div className="mt-2 flex h-14 items-center">
            <AnimatePresence mode="popLayout">
              {state.running ? <Chip key={state.running} id={state.running} layoutId={`sch-${state.running}`} order={order} sub={`rem ${state.remaining[state.running]}`} /> : <span className={`font-mono text-xs ${state.inContextSwitch ? 'text-warn' : 'text-faint'}`}>{state.inContextSwitch ? 'context switch' : 'idle'}</span>}
            </AnimatePresence>
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-accent">t={state.time}</div>
          <div className="text-[10px] text-muted">system clock</div>
        </div>
      </div>
      <div className="rounded-xl border border-line bg-card/70 p-2.5">
        <div className="kicker mb-2">Remaining burst</div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {procs.map((p) => {
            const rem = state.remaining[p.id] ?? p.burst;
            return (
              <div key={p.id} className="flex items-center gap-2 text-xs">
                <span className="w-8 font-mono font-bold" style={{ color: colorFor(p.id, order) }}>{p.id}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${(rem / burst[p.id]) * 100}%`, background: colorFor(p.id, order) }} />
                </div>
                <span className="w-10 text-right font-mono text-muted">{rem}/{p.burst}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="rounded-xl border border-line bg-card/70 p-2.5">
        <div className="kicker mb-1">Gantt chart (built progressively)</div>
        <GanttChart segments={state.segments} order={order} />
      </div>
    </div>
  );
}
