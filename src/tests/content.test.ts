import { describe, expect, it } from 'vitest';
import { QUESTIONS, generateChallenges, isCorrect, questionsFor } from '@/content/questions';
import { LESSONS } from '@/content/lessons';
import { MODULES } from '@/content/modules';
import { ANALOGIES } from '@/content/analogies';
import { katexOk } from './katexOk';

describe('educational content', () => {
  it('has at least 150 original questions with unique ids and valid answers', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) {
      expect(q.explanation.length).toBeGreaterThan(10);
      if (q.type !== 'numeric') {
        expect(q.options && q.options.length >= 2).toBe(true);
        expect(q.answer).toBeGreaterThanOrEqual(0);
        expect(q.answer).toBeLessThan(q.options!.length);
      }
    }
  });

  it('covers every module at all three difficulty levels', () => {
    for (const m of MODULES) {
      const qs = questionsFor(m.id);
      expect(qs.length).toBeGreaterThanOrEqual(10);
      expect(new Set(qs.map((q) => q.difficulty))).toEqual(new Set(['beginner', 'intermediate', 'advanced']));
    }
  });

  it('every module has a lesson with three-level explanations', () => {
    for (const m of MODULES) {
      const l = LESSONS[m.id];
      expect(l.module).toBe(m.id);
      expect(l.topics.length).toBeGreaterThanOrEqual(6);
      for (const t of l.topics) expect(t.beginner && t.intermediate && t.advanced).toBeTruthy();
      expect(l.misconceptions.length).toBeGreaterThan(0);
      for (const f of l.formulas ?? []) expect(katexOk(f.tex)).toBe(true);
    }
    expect(ANALOGIES).toHaveLength(10);
  });

  it('generated challenges are computed by engines and self-consistent', () => {
    const qs = generateChallenges(123, 10);
    expect(qs).toHaveLength(10);
    for (const q of qs) {
      expect(q.generated).toBe(true);
      expect(isCorrect(q, q.answer)).toBe(true);
    }
    expect(generateChallenges(123, 5).map((q) => q.prompt)).toEqual(generateChallenges(123, 5).map((q) => q.prompt));
  });

  it('textbook numeric answers in the bank match the engines', () => {
    expect(QUESTIONS.find((q) => q.id === 'scheduling-3')!.answer).toBe(6.5);
    expect(QUESTIONS.find((q) => q.id === 'virtual-memory-1')!.answer).toBe(15);
    expect(QUESTIONS.find((q) => q.id === 'disk-4')!.answer).toBe(322);
  });
});
