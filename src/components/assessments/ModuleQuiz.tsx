import { useMemo, useState } from 'react';
import { questionsFor, isCorrect, shuffleQuestions } from '@/content/questions';
import type { ModuleId } from '@/content/modules';
import { moduleById } from '@/content/modules';
import { useProgress } from '@/stores/progress';
import { useSettings } from '@/stores/settings';
import { QuestionCard } from './QuestionCard';
import { Callout, Card, Stat } from '@/components/common/ui';
import { pct } from '@/utils/format';

export function ModuleQuiz({ module, onPass }: { module: ModuleId; onPass: () => void }) {
  const [seed, setSeed] = useState(1);
  const qs = useMemo(() => shuffleQuestions(questionsFor(module), seed), [module, seed]);
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [submitted, setSubmitted] = useState(false);
  const [start] = useState(() => Date.now());
  const addAssessment = useProgress((p) => p.addAssessment);
  const reveal = useSettings((s) => s.revealAnswers);
  const score = qs.filter((q) => isCorrect(q, answers[q.id] ?? null)).length;
  const answered = qs.filter((q) => answers[q.id] !== undefined && answers[q.id] !== null).length;
  const title = `${moduleById(module).title} — topic quiz`;
  const submit = () => {
    setSubmitted(true);
    addAssessment({ id: `a-${Date.now()}`, kind: 'topic', title, modules: [module], date: Date.now(), score, total: qs.length, durationSec: Math.round((Date.now() - start) / 1000), perTopic: { [module]: { correct: score, total: qs.length } }, answers: qs.map((q) => ({ qid: q.id, correct: isCorrect(q, answers[q.id] ?? null) })) });
    if (score / qs.length >= 0.6) onPass();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  return (
    <div className="space-y-4">
      {submitted ? (
        <Card kicker="Result" title={title}>
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Score" value={`${score}/${qs.length}`} tone="accent" />
            <Stat label="Percentage" value={pct(score / qs.length, 0)} tone={score / qs.length >= 0.6 ? 'ok' : 'err'} />
            <Stat label="Correct" value={score} tone="ok" />
            <Stat label="Incorrect" value={qs.length - score} tone="err" />
          </div>
          <div className="mt-3">
            {score / qs.length >= 0.6 ? <Callout tone="ok">Stage passed (≥ 60%). Review the explanations below for every question.</Callout> : <Callout tone="warn">Score at least 60% to complete this stage. Review the explanations and retry.</Callout>}
          </div>
          <button className="btn-primary mt-3" onClick={() => { setAnswers({}); setSubmitted(false); setSeed((s) => s + 1); }}>Retry with shuffled questions</button>
        </Card>
      ) : (
        <Callout>Answer all {qs.length} questions, then submit to see detailed explanations for every correct and incorrect answer.</Callout>
      )}
      {qs.map((q, i) => (
        <QuestionCard key={q.id + seed} q={q} index={i} value={answers[q.id] ?? null} onChange={(v) => setAnswers({ ...answers, [q.id]: v })} revealed={submitted} hideAnswer={submitted && !reveal} />
      ))}
      {!submitted && (
        <div className="sticky bottom-3 flex items-center justify-between gap-3 rounded-2xl border border-line bg-card/95 p-3 shadow-card backdrop-blur">
          <span className="text-sm text-muted">{answered}/{qs.length} answered</span>
          <button className="btn-primary" onClick={submit} data-testid="quiz-submit">Submit quiz</button>
        </div>
      )}
    </div>
  );
}
