import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Terminal } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { TraceStep } from '@/types/trace';
import { usePlayback } from '@/hooks/usePlayback';
import { CodeStudio } from './CodeStudio';
import { SPEEDS } from '@/components/concept-theater/ConceptTheater';
import { useGuide } from '@/stores/guide';

interface Props<S> {
  title: string;
  steps: TraceStep<S>[];
  pseudocode: string[];
  c: string;
  python: string;
  lineOf?: (step: TraceStep<S>) => number | undefined;
  center: (step: TraceStep<S>, index: number) => ReactNode;
  calculations?: (step: TraceStep<S>, index: number) => ReactNode;
  onComplete?: () => void;
}

/** Three-panel studio: code (left) · live visualisation (centre) · inspector (right). */
export function ExecutionStudio<S>({ title, steps, pseudocode, c, python, lineOf, center, calculations, onComplete }: Props<S>) {
  const pb = usePlayback(steps.length, { baseMs: 900, onEnd: onComplete });
  const step = steps[pb.index];
  const consoleRef = useRef<HTMLDivElement>(null);
  const publish = useGuide((g) => g.publish);
  useEffect(() => {
    consoleRef.current?.scrollTo({ top: consoleRef.current.scrollHeight });
    if (step) publish({ simulation: title, stepDecision: step.decision, stepExplanation: step.explanation });
  }, [pb.index, step, publish, title]);
  if (!step) return <div className="card card-pad text-sm text-muted">Nothing to execute — check the experiment inputs.</div>;
  const line = lineOf ? lineOf(step) : step.line;
  return (
    <div className="card overflow-hidden" data-testid="execution-studio">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2.5">
        <div className="mr-auto min-w-0">
          <div className="kicker">Code Execution Studio</div>
          <div className="truncate text-sm font-semibold">{title}</div>
        </div>
        <button className="icon-btn" onClick={pb.replay} aria-label="Restart"><RotateCcw size={16} /></button>
        <button className="icon-btn" onClick={pb.prev} disabled={pb.index === 0} aria-label="Step backward"><ChevronLeft size={18} /></button>
        <button className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-[#04121a]" onClick={pb.toggle} aria-label={pb.playing ? 'Pause' : 'Run'}>{pb.playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <button className="icon-btn" onClick={pb.next} disabled={pb.atEnd} aria-label="Step forward"><ChevronRight size={18} /></button>
        <input type="range" className="w-32 accent-[var(--kv-accent)] sm:w-48" min={0} max={steps.length - 1} value={pb.index} onChange={(e) => pb.seek(Number(e.target.value))} aria-label="Execution timeline" />
        <select className="input w-auto py-1 font-mono text-xs" value={pb.speed} onChange={(e) => pb.setSpeed(Number(e.target.value))} aria-label="Speed">
          {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
        </select>
        <span className="font-mono text-xs text-muted">{pb.index + 1}/{steps.length}</span>
      </div>
      <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_300px]">
        <div className="border-b border-line p-3 xl:border-b-0 xl:border-r">
          <CodeStudio pseudocode={pseudocode} c={c} python={python} activeLine={line} height={300} />
        </div>
        <div className="grid-bg min-h-[240px] overflow-auto border-b border-line p-3 xl:border-b-0 xl:border-r">{center(step, pb.index)}</div>
        <div className="flex flex-col gap-3 p-3 text-sm">
          <div>
            <div className="kicker mb-1">Current decision</div>
            <div className="font-semibold text-accent">{step.decision}</div>
            <p className="mt-1 leading-relaxed text-fg/90">{step.explanation}</p>
          </div>
          <div>
            <div className="kicker mb-1">Variable inspector</div>
            <div className="rounded-lg border border-line bg-bg2 p-2 font-mono text-xs">
              {Object.entries(step.vars).length ? (
                Object.entries(step.vars).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-2 py-0.5">
                    <span className="text-muted">{k}</span>
                    <span className={step.prevState !== null ? 'text-fg' : ''}>{String(v)}</span>
                  </div>
                ))
              ) : (
                <span className="text-faint">no variables changed</span>
              )}
            </div>
          </div>
          {calculations && (
            <div>
              <div className="kicker mb-1">Calculations</div>
              <div className="rounded-lg border border-line bg-bg2 p-2 text-xs">{calculations(step, pb.index)}</div>
            </div>
          )}
          <div className="min-h-0 flex-1">
            <div className="kicker mb-1 flex items-center gap-1"><Terminal size={12} /> Console</div>
            <div ref={consoleRef} className="h-36 overflow-auto rounded-lg border border-line bg-[#05080f] p-2 font-mono text-[11px] leading-5 text-[#9be7c4]">
              {steps.slice(0, pb.index + 1).map((s) => (
                <div key={s.step}>
                  <span className="text-[#56657d]">[{String(s.time).padStart(3, ' ')}]</span> {s.decision}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
