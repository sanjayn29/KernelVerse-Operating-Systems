import { Bot, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { GUIDE_ACTIONS, getGuideProvider, type GuideAction, type GuideAnswer } from '@/utils/guideProvider';
import { useGuide } from '@/stores/guide';
import { useProgress } from '@/stores/progress';
import { Formula } from '@/components/common/Formula';
import { moduleById } from '@/content/modules';
import { QuestionCard } from '@/components/assessments/QuestionCard';

export function KernelGuidePanel() {
  const open = useGuide((g) => g.open);
  const setOpen = useGuide((g) => g.setOpen);
  const ctx = useGuide((g) => g.context);
  const bump = useProgress((p) => p.bump);
  const [answer, setAnswer] = useState<GuideAnswer | null>(null);
  const [seed, setSeed] = useState(0);
  if (!open) return null;
  const ask = async (a: GuideAction) => {
    const s = seed + 1;
    setSeed(s);
    setAnswer(await getGuideProvider().answer(a, ctx, s));
    bump('guideQuestions');
  };
  return (
    <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l border-line bg-bg2 shadow-2xl" aria-label="KernelGuide teaching assistant" data-testid="kernelguide">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-accent2/15 text-accent2">
          <Bot size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display font-semibold">KernelGuide</div>
          <div className="truncate text-xs text-muted">{ctx.module ? moduleById(ctx.module).title : 'Overview'}{ctx.simulation ? ` · ${ctx.simulation}` : ''}</div>
        </div>
        <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close KernelGuide">
          <X size={18} />
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5 border-b border-line p-3">
        {GUIDE_ACTIONS.map((a) => (
          <button key={a.id} className="chip hover:border-accent hover:text-accent" onClick={() => ask(a.id)}>
            {a.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
        {!answer ? (
          <div className="text-sm text-muted">
            <Sparkles size={16} className="mb-2 text-accent2" />
            Pick a question above. KernelGuide answers from curated lesson content and from the exact state of the simulation you are viewing — no internet or AI service needed.
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{answer.title}</h3>
              <span className="chip">{answer.source === 'simulation' ? 'from simulation' : 'curated'}</span>
            </div>
            {answer.paragraphs.map((p, i) => (
              <p key={i} className="leading-relaxed text-fg/90">{p}</p>
            ))}
            {answer.formulas?.map((f) => (
              <div key={f.name} className="rounded-xl border border-line bg-card p-3">
                <div className="text-xs font-semibold text-muted">{f.name}</div>
                <Formula tex={f.tex} block />
                <div className="text-xs text-muted">{f.explain}</div>
              </div>
            ))}
            {answer.question && <QuestionCard key={answer.question.id + seed} q={answer.question} instant />}
          </div>
        )}
      </div>
    </aside>
  );
}
