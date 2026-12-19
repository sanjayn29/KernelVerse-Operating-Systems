import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { TraceStep } from '@/types/trace';
import { usePlayback, type Playback } from '@/hooks/usePlayback';
import { setActiveTheater } from '@/hooks/useActiveTheater';
import { useSettings } from '@/stores/settings';
import { useGuide } from '@/stores/guide';
import { useLab } from '@/stores/lab';

export const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4];

interface Props<S> {
  id: string;
  title: string;
  subtitle?: string;
  steps: TraceStep<S>[];
  render: (step: TraceStep<S>, index: number, pb: Playback) => ReactNode;
  /** Optional side panel (e.g. pseudocode) rendered next to the stage */
  side?: (step: TraceStep<S>, index: number) => ReactNode;
  onComplete?: () => void;
  onStep?: (step: TraceStep<S>, index: number) => void;
  baseMs?: number;
  autoPlay?: boolean;
  hideVars?: boolean;
  stageClassName?: string;
  footer?: ReactNode;
}

/**
 * Concept Theater — an interactive "video player" for execution traces.
 * Every frame is rendered from a real simulation state; nothing is pre-recorded.
 */
export function ConceptTheater<S>({ id, title, subtitle, steps, render, side, onComplete, onStep, baseMs = 1100, autoPlay = false, hideVars = false, stageClassName = '', footer }: Props<S>) {
  const defaultSpeed = useSettings((s) => s.defaultSpeed);
  const narrationDefault = useSettings((s) => s.narration);
  const [narrate, setNarrate] = useState(narrationDefault);
  const pb = usePlayback(steps.length, { baseMs, initialSpeed: defaultSpeed, autoPlay, onEnd: onComplete });
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(false);
  const step = steps[pb.index];
  const publish = useGuide((g) => g.publish);
  const setRunning = useLab((l) => l.setRunning);

  const toggleFs = () => {
    const el = rootRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen?.();
    else void el.requestFullscreen?.().catch(() => undefined);
  };

  useEffect(() => {
    const h = () => setIsFs(document.fullscreenElement === rootRef.current);
    document.addEventListener('fullscreenchange', h);
    return () => document.removeEventListener('fullscreenchange', h);
  }, []);

  // Register as the active theater for global shortcuts
  const pbRef = useRef(pb);
  pbRef.current = pb;
  useEffect(() => {
    const entry = { get pb() { return pbRef.current; }, fullscreen: toggleFs } as { pb: Playback; fullscreen: () => void };
    setActiveTheater(entry);
    return () => setActiveTheater(null);
  }, []);

  useEffect(() => {
    setRunning(id, pb.playing);
    return () => setRunning(id, false);
  }, [id, pb.playing, setRunning]);

  // Publish context for KernelGuide and narrate
  useEffect(() => {
    if (!step) return;
    publish({ simulation: title, stepDecision: step.decision, stepExplanation: step.explanation });
    onStep?.(step, pb.index);
    if (narrate && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(`${step.decision}. ${step.explanation}`);
      u.rate = Math.min(1.6, 0.9 + (pb.speed - 1) * 0.2);
      window.speechSynthesis.speak(u);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pb.index, step?.decision, step?.explanation, narrate]);

  useEffect(() => () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.key === ' ' || e.key === 'k') {
      e.preventDefault();
      pb.toggle();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      pb.next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      pb.prev();
    } else if (e.key === 'Home') pb.seek(0);
    else if (e.key === 'End') pb.seek(steps.length - 1);
    else if (e.key === 'f') toggleFs();
  };

  if (!steps.length || !step) {
    return <div className="card card-pad text-sm text-muted">No steps to play — adjust the inputs to generate a simulation.</div>;
  }

  const vars = Object.entries(step.vars ?? {});
  const many = steps.length > 48;

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={onKey}
      onMouseDown={() => setActiveTheater({ get pb() { return pbRef.current; }, fullscreen: toggleFs } as { pb: Playback; fullscreen: () => void })}
      className={`card overflow-hidden outline-none ${isFs ? 'flex h-screen flex-col rounded-none text-[1.15rem]' : ''}`}
      aria-label={`${title} — concept theater. Space to play or pause, arrow keys to step.`}
      data-testid={`theater-${id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="kicker flex items-center gap-2">
            {pb.playing ? <span className="live-dot" /> : <span className="inline-block h-[7px] w-[7px] rounded-full bg-faint" />} Concept Theater
          </div>
          <h3 className="truncate text-[0.95rem] font-semibold">{title}</h3>
          {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
        </div>
        <div className="font-mono text-xs text-muted">
          step <span className="text-fg">{pb.index + 1}</span>/{steps.length} · t=<span className="text-accent">{step.time}</span>
        </div>
      </div>

      <div className={`grid gap-0 ${side ? 'lg:grid-cols-[1fr_300px]' : ''} ${isFs ? 'min-h-0 flex-1' : ''}`}>
        <div className={`grid-bg relative min-h-[260px] overflow-auto p-4 ${stageClassName}`}>{render(step, pb.index, pb)}</div>
        {side && <div className="border-t border-line bg-bg2/50 p-3 lg:border-l lg:border-t-0">{side(step, pb.index)}</div>}
      </div>

      <div className="border-t border-line bg-bg2/40 px-4 py-3" aria-live="polite">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-accent">{step.decision}</div>
            <p className="mt-0.5 text-sm leading-relaxed text-fg/90">{step.explanation}</p>
          </div>
          {!hideVars && vars.length > 0 && (
            <div className="flex max-w-full flex-wrap gap-1.5">
              {vars.map(([k, v]) => (
                <span key={k} className="rounded-md border border-line bg-card px-2 py-0.5 font-mono text-[11px]">
                  <span className="text-muted">{k}</span>=<span className="text-fg">{String(v)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-line px-3 py-2.5">
        <button type="button" className="icon-btn" onClick={pb.replay} aria-label="Replay from start" title="Replay (Home)">
          <RotateCcw size={16} />
        </button>
        <button type="button" className="icon-btn" onClick={pb.prev} disabled={pb.index === 0} aria-label="Previous step" title="Previous step (←)">
          <ChevronLeft size={18} />
        </button>
        <button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-[#04121a]" onClick={pb.toggle} aria-label={pb.playing ? 'Pause' : 'Play'} title="Play / pause (Space)" data-testid="theater-play">
          {pb.playing ? <Pause size={16} /> : <Play size={16} />}
        </button>
        <button type="button" className="icon-btn" onClick={pb.next} disabled={pb.atEnd} aria-label="Next step" title="Next step (→)" data-testid="theater-next">
          <ChevronRight size={18} />
        </button>
        <div className="mx-1 flex min-w-[140px] flex-1 flex-col justify-center">
          <input type="range" min={0} max={steps.length - 1} value={pb.index} onChange={(e) => pb.seek(Number(e.target.value))} aria-label="Timeline" className="w-full accent-[var(--kv-accent)]" />
          {!many && (
            <div className="mt-1 flex gap-[3px]" aria-hidden>
              {steps.map((s, i) => (
                <button key={i} tabIndex={-1} onClick={() => pb.seek(i)} title={s.decision} className={`h-1.5 flex-1 rounded-full transition-colors ${i === pb.index ? 'bg-accent' : i < pb.index ? 'bg-accent/40' : 'bg-line'}`} />
              ))}
            </div>
          )}
        </div>
        <label className="sr-only" htmlFor={`${id}-speed`}>
          Playback speed
        </label>
        <select id={`${id}-speed`} className="input w-auto py-1 font-mono text-xs" value={pb.speed} onChange={(e) => pb.setSpeed(Number(e.target.value))}>
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
        <button type="button" className={`icon-btn ${narrate ? 'text-accent' : ''}`} onClick={() => setNarrate(!narrate)} aria-pressed={narrate} aria-label="Toggle narration" title="Narration (text-to-speech)">
          {narrate ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
        <button type="button" className="icon-btn" onClick={toggleFs} aria-label="Toggle fullscreen" title="Fullscreen (F)">
          {isFs ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      {footer}
    </div>
  );
}
