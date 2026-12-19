/**
 * A structured execution trace. Every simulation engine produces one of these,
 * and the Concept Theater / animation controller consumes it.
 */
export type VarValue = string | number | boolean | null;

export interface TraceStep<S> {
  /** 0-based step index */
  step: number;
  /** Simulation clock value for this step (engine-defined unit) */
  time: number;
  /** Ids of components that are active / highlighted at this step */
  active: string[];
  /** State before this step (null for the first step) */
  prevState: S | null;
  /** State after this step */
  state: S;
  /** Short algorithm decision, e.g. "Dispatch P2" */
  decision: string;
  /** Human-readable explanation of why this happened */
  explanation: string;
  /** Variables updated at this step (for the variable inspector) */
  vars: Record<string, VarValue>;
  /** Metrics calculated so far */
  metrics?: Record<string, number>;
  /** Active pseudocode line (1-based) for code synchronisation */
  line?: number;
}

export type Trace<S> = TraceStep<S>[];

export interface StepInput<S> {
  time: number;
  state: S;
  decision: string;
  explanation: string;
  active?: string[];
  vars?: Record<string, VarValue>;
  metrics?: Record<string, number>;
  line?: number;
}

/** Records trace steps, filling step numbers and previous states automatically. */
export class TraceRecorder<S> {
  private steps: TraceStep<S>[] = [];
  constructor(private readonly maxSteps = 5000) {}

  push(input: StepInput<S>): void {
    if (this.steps.length >= this.maxSteps) {
      throw new Error(`Simulation exceeded ${this.maxSteps} steps — aborted to prevent an infinite loop.`);
    }
    const prev = this.steps.length ? this.steps[this.steps.length - 1].state : null;
    this.steps.push({
      step: this.steps.length,
      time: input.time,
      active: input.active ?? [],
      prevState: prev,
      state: input.state,
      decision: input.decision,
      explanation: input.explanation,
      vars: input.vars ?? {},
      metrics: input.metrics,
      line: input.line,
    });
  }

  get length(): number {
    return this.steps.length;
  }

  done(): Trace<S> {
    return this.steps;
  }
}

/** Result wrapper for validated engine inputs. */
export type Validation = { ok: true } | { ok: false; errors: string[] };
