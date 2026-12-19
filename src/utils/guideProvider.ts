import { LESSONS } from '@/content/lessons';
import { moduleById } from '@/content/modules';
import { questionsFor } from '@/content/questions';
import { ANALOGIES } from '@/content/analogies';
import type { GuideContext } from '@/stores/guide';
import type { Question } from '@/content/types';

export type GuideAction =
  | 'explain'
  | 'simple'
  | 'step'
  | 'why-process'
  | 'why-fault'
  | 'why-unsafe'
  | 'formula'
  | 'example'
  | 'mistakes'
  | 'practice';

export const GUIDE_ACTIONS: { id: GuideAction; label: string }[] = [
  { id: 'explain', label: 'Explain this concept' },
  { id: 'simple', label: 'Explain in simple English' },
  { id: 'step', label: 'Explain the current step' },
  { id: 'why-process', label: 'Why did this process execute?' },
  { id: 'why-fault', label: 'Why did this page fault occur?' },
  { id: 'why-unsafe', label: 'Why is this state unsafe?' },
  { id: 'formula', label: 'Show the formula' },
  { id: 'example', label: 'Give a real-world example' },
  { id: 'mistakes', label: 'Show common mistakes' },
  { id: 'practice', label: 'Give me a practice question' },
];

export interface GuideAnswer {
  title: string;
  paragraphs: string[];
  formulas?: { name: string; tex: string; explain: string }[];
  question?: Question;
  source: 'curated' | 'simulation';
}

/**
 * Pluggable provider interface. The default implementation is fully deterministic and offline:
 * it uses curated lesson content plus facts published by the running simulation.
 * An optional AI-backed provider can implement the same interface later.
 */
export interface GuideProvider {
  answer(action: GuideAction, ctx: GuideContext, seed: number): Promise<GuideAnswer>;
}

const noSim = (what: string): GuideAnswer => ({ title: 'Nothing to analyse yet', paragraphs: [`Run or play a simulation that involves ${what}, then ask again. KernelGuide explains the exact step you are looking at, using values from the simulation.`], source: 'curated' });

export const curatedProvider: GuideProvider = {
  async answer(action, ctx, seed) {
    const lesson = ctx.module ? LESSONS[ctx.module] : null;
    const modTitle = ctx.module ? moduleById(ctx.module).title : 'KernelVerse';
    const facts = ctx.facts ?? {};
    switch (action) {
      case 'explain':
        if (!lesson) return { title: 'KernelVerse', paragraphs: ['Open any module from the sidebar and KernelGuide will explain its concepts. Each module has six stages: Learn, Watch, Experiment, Code, Analyze and Quiz.'], source: 'curated' };
        return { title: modTitle, paragraphs: [lesson.intro.intermediate, lesson.intro.advanced], source: 'curated' };
      case 'simple':
        if (!lesson) return { title: 'In simple English', paragraphs: ['An operating system is the manager of your computer: it shares the processor, memory and devices between programs and keeps them safe from each other.'], source: 'curated' };
        return { title: `${modTitle} — in simple English`, paragraphs: [lesson.intro.beginner, ...lesson.topics.slice(0, 3).map((t) => `${t.title}: ${t.beginner}`)], source: 'curated' };
      case 'step':
        if (!ctx.stepExplanation) return noSim('step-by-step execution');
        return { title: ctx.stepDecision ?? 'Current step', paragraphs: [ctx.stepExplanation, ctx.simulation ? `Source: ${ctx.simulation}.` : ''].filter(Boolean), source: 'simulation' };
      case 'why-process':
        if (!facts.sched_running) return noSim('CPU scheduling');
        return { title: `Why ${facts.sched_running} is on the CPU`, paragraphs: [String(facts.sched_reason ?? ctx.stepExplanation ?? ''), `Algorithm: ${facts.sched_algorithm}. Clock t = ${facts.sched_time}. Ready queue at this moment: ${facts.sched_ready || 'empty'}.`], source: 'simulation' };
      case 'why-fault':
        if (facts.page_ref === undefined) return noSim('page replacement');
        return facts.page_hit
          ? { title: `Page ${facts.page_ref} was a HIT`, paragraphs: [`Page ${facts.page_ref} was already resident in a frame (${facts.page_frames}), so no page fault occurred.`, String(facts.page_reason ?? '')], source: 'simulation' }
          : { title: `Why page ${facts.page_ref} faulted`, paragraphs: [`Page ${facts.page_ref} was not in any frame before this reference (frames were ${facts.page_prev_frames}). Every reference to a non-resident page traps to the OS as a page fault.`, String(facts.page_reason ?? ''), `Algorithm: ${facts.page_algorithm}.`], source: 'simulation' };
      case 'why-unsafe':
        if (facts.banker_safe === undefined) return noSim("the Banker's algorithm");
        return facts.banker_safe
          ? { title: 'This state is SAFE', paragraphs: [`A safe sequence exists: ${facts.banker_sequence}. Each process in that order can obtain its full Need from Work and then release its allocation.`], source: 'simulation' }
          : { title: 'Why this state is UNSAFE', paragraphs: [`After ${facts.banker_sequence || 'no process'} finished, Work = ${facts.banker_work}. Every remaining process has some Need component larger than Work, so none is guaranteed to finish.`, 'Unsafe does not mean deadlocked yet — but the OS can no longer guarantee that deadlock will be avoided, so Banker’s refuses requests that lead here.'], source: 'simulation' };
      case 'formula':
        if (!lesson?.formulas?.length) return { title: 'Formulas', paragraphs: [lesson ? 'This module is mostly conceptual. Formulas appear in CPU Scheduling, Threads, Deadlocks, Memory, Virtual Memory and Disk Scheduling.' : 'Open a module to see its formulas.'], source: 'curated' };
        return { title: `${modTitle} — formulas`, paragraphs: [], formulas: lesson.formulas, source: 'curated' };
      case 'example': {
        const an = ANALOGIES.filter((a) => a.module === ctx.module);
        if (!lesson) return { title: 'Real-world example', paragraphs: [ANALOGIES[seed % ANALOGIES.length].scene + ': ' + ANALOGIES[seed % ANALOGIES.length].connection], source: 'curated' };
        return { title: lesson.analogy.title, paragraphs: [lesson.analogy.story, ...an.map((a) => `${a.concept}: ${a.scene}. ${a.connection}`), `Limitation: ${lesson.analogy.limits}`, ...lesson.examples.map((e) => `• ${e}`)], source: 'curated' };
      }
      case 'mistakes':
        if (!lesson) return { title: 'Common mistakes', paragraphs: ['Open a module to see its common misconceptions.'], source: 'curated' };
        return { title: 'Common mistakes', paragraphs: lesson.misconceptions.map((m) => `✗ ${m.myth} → ✓ ${m.truth}`), source: 'curated' };
      case 'practice': {
        if (!ctx.module) return { title: 'Practice', paragraphs: ['Open a module first, or visit the Assessment Center.'], source: 'curated' };
        const qs = questionsFor(ctx.module);
        return { title: 'Practice question', paragraphs: [], question: qs[seed % qs.length], source: 'curated' };
      }
    }
  },
};

let provider: GuideProvider = curatedProvider;
export const setGuideProvider = (p: GuideProvider) => {
  provider = p;
};
export const getGuideProvider = () => provider;
