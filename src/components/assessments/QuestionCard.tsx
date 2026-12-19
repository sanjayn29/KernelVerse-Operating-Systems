import { CheckCircle2, XCircle } from 'lucide-react';
import { useId, useState } from 'react';
import type { Question } from '@/content/types';
import { isCorrect } from '@/content/questions';
import { Badge } from '@/components/common/ui';

const TYPE_LABEL: Record<Question['type'], string> = { mcq: 'Multiple choice', tf: 'True / False', numeric: 'Numerical', predict: 'Predict the output', trace: 'Algorithm tracing', scenario: 'Scenario' };

interface Props {
  q: Question;
  index?: number;
  /** Controlled mode */
  value?: number | null;
  onChange?: (v: number | null) => void;
  revealed?: boolean;
  /** Instant mode: reveal after the student checks the answer */
  instant?: boolean;
  hideAnswer?: boolean;
}

export function QuestionCard({ q, index, value, onChange, revealed, instant, hideAnswer }: Props) {
  const [local, setLocal] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [text, setText] = useState('');
  const id = useId();
  const v = value !== undefined ? value : local;
  const set = (n: number | null) => (onChange ? onChange(n) : setLocal(n));
  const show = (revealed ?? false) || (instant && checked);
  const correct = isCorrect(q, v);
  return (
    <fieldset className="card card-pad" data-testid="question">
      <legend className="sr-only">Question {index !== undefined ? index + 1 : ''}</legend>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {index !== undefined && <span className="font-mono text-xs text-faint">Q{index + 1}</span>}
        <Badge>{TYPE_LABEL[q.type]}</Badge>
        <Badge tone={q.difficulty === 'beginner' ? 'ok' : q.difficulty === 'intermediate' ? 'warn' : 'err'}>{q.difficulty}</Badge>
        {q.generated && <Badge tone="violet">Simulation challenge</Badge>}
      </div>
      <p className="mb-3 text-[0.95rem] font-medium leading-relaxed">{q.prompt}</p>
      {q.type === 'numeric' ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={id} className="text-sm text-muted">Your answer</label>
          <input
            id={id}
            className="input w-40 font-mono"
            inputMode="decimal"
            value={value !== undefined ? (value === null || Number.isNaN(value) ? text : String(value)) : text}
            disabled={show}
            onChange={(e) => {
              setText(e.target.value);
              const n = e.target.value.trim() === '' ? null : Number(e.target.value);
              set(n === null || Number.isNaN(n) ? null : n);
            }}
          />
        </div>
      ) : (
        <div className="grid gap-1.5" role="radiogroup">
          {q.options!.map((o, i) => {
            const selected = v === i;
            const isAns = i === q.answer;
            const tone = show ? (isAns ? 'border-ok bg-ok/10' : selected ? 'border-err bg-err/10' : 'border-line') : selected ? 'border-accent bg-accent/10' : 'border-line hover:bg-card2';
            return (
              <button key={i} type="button" role="radio" aria-checked={selected} disabled={show} onClick={() => set(i)} className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors ${tone}`}>
                <span className="mt-0.5 font-mono text-xs text-faint">{String.fromCharCode(65 + i)}</span>
                <span className="flex-1">{o}</span>
                {show && isAns && <CheckCircle2 size={16} className="text-ok" />}
                {show && selected && !isAns && <XCircle size={16} className="text-err" />}
              </button>
            );
          })}
        </div>
      )}
      {instant && !checked && (
        <button className="btn-primary mt-3" disabled={v === null} onClick={() => setChecked(true)}>
          Check answer
        </button>
      )}
      {show && !hideAnswer && (
        <div className={`mt-3 rounded-xl border p-3 text-sm ${correct ? 'border-ok/40 bg-ok/5' : 'border-err/40 bg-err/5'}`}>
          <div className={`mb-1 font-semibold ${correct ? 'text-ok' : 'text-err'}`}>
            {v === null ? 'Not answered.' : correct ? 'Correct!' : 'Not quite.'}
            {q.type === 'numeric' && ` Expected answer: ${q.answer}.`}
            {q.type !== 'numeric' && !correct && ` Correct answer: ${String.fromCharCode(65 + q.answer)}.`}
          </div>
          {!correct && v !== null && q.why?.[v] && <p className="mb-1">{q.why[v]}</p>}
          <p className="leading-relaxed text-fg/90">{q.explanation}</p>
        </div>
      )}
    </fieldset>
  );
}
