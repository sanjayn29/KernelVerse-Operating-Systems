import { ChevronDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LESSONS } from '@/content/lessons';
import { ANALOGIES } from '@/content/analogies';
import type { Level } from '@/content/types';
import type { ModuleId } from '@/content/modules';
import { Card, Segmented } from '@/components/common/ui';
import { Formula } from '@/components/common/Formula';
import { AnimatedAnalogy } from '@/components/animations/AnimatedAnalogy';

export function LessonView({ module }: { module: ModuleId }) {
  const lesson = LESSONS[module];
  const [level, setLevel] = useState<Level>('beginner');
  const [params] = useSearchParams();
  const focus = params.get('topic');
  const [open, setOpen] = useState<string | null>(focus ?? lesson.topics[0]?.id ?? null);
  useEffect(() => {
    if (focus) {
      setOpen(focus);
      setTimeout(() => document.getElementById(`topic-${focus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    }
  }, [focus]);
  const extra = ANALOGIES.filter((a) => a.module === module);
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <Card kicker="Overview" title="What is this about?" actions={<Segmented label="Explanation level" value={level} onChange={setLevel} options={[{ value: 'beginner', label: 'Beginner' }, { value: 'intermediate', label: 'Intermediate' }, { value: 'advanced', label: 'Advanced' }]} />}>
          <p className="leading-relaxed text-fg/90">{lesson.intro[level]}</p>
        </Card>
        <Card kicker={`${lesson.topics.length} topics`} title="Topics" pad>
          <div className="divide-y divide-line">
            {lesson.topics.map((t) => (
              <div key={t.id} id={`topic-${t.id}`} className="py-1">
                <button className="flex w-full items-center justify-between gap-3 py-2 text-left font-medium" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}>
                  {t.title}
                  <ChevronDown size={16} className={`shrink-0 text-muted transition-transform ${open === t.id ? 'rotate-180' : ''}`} />
                </button>
                {open === t.id && (
                  <div className="grid gap-2 pb-3 text-sm md:grid-cols-3">
                    {(['beginner', 'intermediate', 'advanced'] as Level[]).map((l) => (
                      <div key={l} className={`rounded-xl border p-3 ${l === level ? 'border-accent/50 bg-accent/5' : 'border-line'}`}>
                        <div className="kicker mb-1">{l}</div>
                        <p className="leading-relaxed">{t[l]}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
        <div className="grid gap-5 md:grid-cols-2">
          <Card kicker="Trade-offs" title="Advantages">
            <ul className="list-disc space-y-1 pl-5 text-sm">{lesson.pros.map((p) => <li key={p}>{p}</li>)}</ul>
          </Card>
          <Card kicker="Trade-offs" title="Disadvantages">
            <ul className="list-disc space-y-1 pl-5 text-sm">{lesson.cons.map((p) => <li key={p}>{p}</li>)}</ul>
          </Card>
        </div>
        <Card kicker="Watch out" title="Common misconceptions">
          <div className="space-y-2 text-sm">
            {lesson.misconceptions.map((m) => (
              <div key={m.myth} className="rounded-xl border border-line p-3">
                <div className="text-err">✗ {m.myth}</div>
                <div className="mt-1 text-ok">✓ {m.truth}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="space-y-5">
        <AnimatedAnalogy title={lesson.analogy.title} scene={lesson.analogy.story} mapping={lesson.analogy.mapping} connection="Each real-world element maps directly to the OS concept shown on the right." limitation={lesson.analogy.limits} />
        {extra.map((a) => (
          <AnimatedAnalogy key={a.id} title={a.concept} scene={a.scene} mapping={a.actors} connection={a.connection} limitation={a.limitation} />
        ))}
        <Card kicker="Glossary" title="Technical terminology">
          <dl className="space-y-2 text-sm">
            {lesson.definitions.map((d) => (
              <div key={d.term}><dt className="font-semibold">{d.term}</dt><dd className="text-muted">{d.def}</dd></div>
            ))}
          </dl>
        </Card>
        {lesson.formulas && (
          <Card kicker="Math" title="Key formulas">
            <div className="space-y-3">
              {lesson.formulas.map((f) => (
                <div key={f.name}>
                  <div className="text-xs font-semibold text-muted">{f.name}</div>
                  <Formula tex={f.tex} block />
                  <div className="text-xs text-faint">{f.explain}</div>
                </div>
              ))}
            </div>
          </Card>
        )}
        <Card kicker="In practice" title="Practical examples">
          <ul className="list-disc space-y-1 pl-5 text-sm">{lesson.examples.map((e) => <li key={e}>{e}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
