import type { ModuleId } from './modules';

export type Level = 'beginner' | 'intermediate' | 'advanced';

export interface Topic {
  id: string;
  title: string;
  beginner: string;
  intermediate: string;
  advanced: string;
}

export interface Analogy {
  title: string;
  story: string;
  mapping: [string, string][];
  limits: string;
}

export interface FormulaInfo {
  name: string;
  tex: string;
  explain: string;
}

export interface Lesson {
  module: ModuleId;
  intro: Record<Level, string>;
  topics: Topic[];
  definitions: { term: string; def: string }[];
  analogy: Analogy;
  examples: string[];
  pros: string[];
  cons: string[];
  misconceptions: { myth: string; truth: string }[];
  formulas?: FormulaInfo[];
}

export type QuestionType = 'mcq' | 'tf' | 'numeric' | 'predict' | 'trace' | 'scenario';
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export interface Question {
  id: string;
  module: ModuleId;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  /** For choice questions (mcq / tf / predict / trace / scenario) */
  options?: string[];
  /** Index of the correct option, or the numeric answer for type 'numeric' */
  answer: number;
  tolerance?: number;
  explanation: string;
  /** Optional per-option feedback for wrong choices */
  why?: Record<number, string>;
  generated?: boolean;
}
