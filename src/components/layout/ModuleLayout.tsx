import { CheckCircle2, ChevronLeft, ChevronRight, Circle } from 'lucide-react';
import { useCallback, useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { STAGES, moduleById, type ModuleId, type StageId } from '@/content/modules';
import { useProgress } from '@/stores/progress';
import { ModuleContext, type ModuleCtx } from './moduleContext';
import { LessonView } from './LessonView';
import { ModuleQuiz } from '@/components/assessments/ModuleQuiz';
import { Badge, PageHeader, ProgressBar } from '@/components/common/ui';

interface Props {
  module: ModuleId;
  watch: ReactNode;
  experiment: ReactNode;
  code: ReactNode;
  analyze: ReactNode;
}

const MANUAL: StageId[] = ['learn', 'code', 'analyze'];

export function ModuleLayout({ module, watch, experiment, code, analyze }: Props) {
  const info = moduleById(module);
  const [params, setParams] = useSearchParams();
  const stage = (STAGES.find((s) => s.id === params.get('stage'))?.id ?? 'learn') as StageId;
  const done = useProgress((p) => p.stages[module]) ?? [];
  const completeStage = useProgress((p) => p.completeStage);
  const recordExperiment = useProgress((p) => p.recordExperiment);
  const complete = useCallback((s: StageId) => completeStage(module, s), [completeStage, module]);
  const ctx = useMemo<ModuleCtx>(() => ({ module, complete, experiment: (sim) => { recordExperiment(`${module}:${sim}`); complete('experiment'); } }), [module, complete, recordExperiment]);
  const idx = STAGES.findIndex((s) => s.id === stage);
  const go = (s: StageId) => {
    setParams({ stage: s });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const body: Record<StageId, ReactNode> = {
    learn: <LessonView module={module} />,
    watch,
    experiment,
    code,
    analyze,
    quiz: <ModuleQuiz module={module} onPass={() => complete('quiz')} />,
  };
  return (
    <ModuleContext.Provider value={ctx}>
      <PageHeader num={info.num} title={info.title} blurb={info.blurb}>
        <div className="w-48">
          <div className="mb-1 flex justify-between text-xs text-muted"><span>Module progress</span><span className="font-mono">{done.length}/6</span></div>
          <ProgressBar value={done.length / 6} tone={done.length === 6 ? 'ok' : 'accent'} label="Module progress" />
          <div className="mt-1.5 text-right"><Badge tone="violet">Unlocks: {info.achievement}</Badge></div>
        </div>
      </PageHeader>
      <div role="tablist" aria-label="Learning stages" className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-bg2 p-1">
        {STAGES.map((s, i) => (
          <button key={s.id} role="tab" aria-selected={stage === s.id} onClick={() => go(s.id)} data-testid={`stage-${s.id}`} className={`flex min-w-fit flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${stage === s.id ? 'bg-card text-fg shadow-card' : 'text-muted hover:text-fg'}`}>
            {done.includes(s.id) ? <CheckCircle2 size={15} className="text-ok" /> : <Circle size={15} className="text-faint" />}
            <span className="font-mono text-[10px] text-faint">{i + 1}</span>
            <span className="hidden sm:inline">{s.label}</span>
            <span className="sm:hidden">{s.short}</span>
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={STAGES[idx].label}>{body[stage]}</div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <button className="btn-ghost" disabled={idx === 0} onClick={() => go(STAGES[idx - 1].id)}><ChevronLeft size={16} /> {idx > 0 ? STAGES[idx - 1].short : 'Previous'}</button>
        {MANUAL.includes(stage) && (
          done.includes(stage) ? <span className="flex items-center gap-1.5 text-sm text-ok"><CheckCircle2 size={16} /> Stage complete</span> : (
            <button className="btn-ghost border-ok/50 text-ok" onClick={() => complete(stage)} data-testid="mark-complete">
              <CheckCircle2 size={16} /> {stage === 'learn' ? 'I have studied this concept' : stage === 'code' ? 'I traced the code' : 'I reviewed the analysis'}
            </button>
          )
        )}
        {!MANUAL.includes(stage) && !done.includes(stage) && (
          <span className="text-xs text-muted">{stage === 'watch' ? 'Completes when an animation is played to the end.' : stage === 'experiment' ? 'Completes when you run an experiment.' : 'Completes when you score ≥ 60%.'}</span>
        )}
        {!MANUAL.includes(stage) && done.includes(stage) && <span className="flex items-center gap-1.5 text-sm text-ok"><CheckCircle2 size={16} /> Stage complete</span>}
        <button className="btn-primary" disabled={idx === STAGES.length - 1} onClick={() => go(STAGES[idx + 1].id)}>{idx < STAGES.length - 1 ? STAGES[idx + 1].short : 'Next'} <ChevronRight size={16} /></button>
      </div>
    </ModuleContext.Provider>
  );
}
