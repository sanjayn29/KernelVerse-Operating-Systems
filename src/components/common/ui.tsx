import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { useId, type ReactNode } from 'react';

export function Card({ children, className = '', pad = true, title, kicker, actions, id }: { children: ReactNode; className?: string; pad?: boolean; title?: ReactNode; kicker?: string; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className={`card ${pad ? 'card-pad' : ''} ${className}`}>
      {(title || kicker || actions) && (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {kicker && <div className="kicker mb-1">{kicker}</div>}
            {title && <h3 className="text-base font-semibold text-fg">{title}</h3>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone = 'default' }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'default' | 'accent' | 'ok' | 'warn' | 'err' }) {
  const color = { default: 'text-fg', accent: 'text-accent', ok: 'text-ok', warn: 'text-warn', err: 'text-err' }[tone];
  return (
    <div className="rounded-xl border border-line bg-card2/60 px-3.5 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 font-mono text-xl font-semibold ${color}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-faint">{hint}</div>}
    </div>
  );
}

export function Callout({ tone = 'info', title, children }: { tone?: 'info' | 'ok' | 'warn' | 'err'; title?: ReactNode; children: ReactNode }) {
  const map = {
    info: { Icon: Info, cls: 'border-accent/30 bg-accent/5', ic: 'text-accent' },
    ok: { Icon: CheckCircle2, cls: 'border-ok/30 bg-ok/5', ic: 'text-ok' },
    warn: { Icon: AlertTriangle, cls: 'border-warn/30 bg-warn/5', ic: 'text-warn' },
    err: { Icon: XCircle, cls: 'border-err/30 bg-err/5', ic: 'text-err' },
  }[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 text-sm ${map.cls}`} role={tone === 'err' ? 'alert' : undefined}>
      <map.Icon size={18} className={`mt-0.5 shrink-0 ${map.ic}`} aria-hidden />
      <div className="min-w-0 leading-relaxed">
        {title && <div className="mb-0.5 font-semibold">{title}</div>}
        {children}
      </div>
    </div>
  );
}

export function ErrorList({ errors }: { errors: string[] | string | null | undefined }) {
  if (!errors || (Array.isArray(errors) && !errors.length)) return null;
  const list = Array.isArray(errors) ? errors : [errors];
  return (
    <Callout tone="err" title="Please fix the input">
      <ul className="list-disc pl-4">
        {list.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </Callout>
  );
}

export function NumberField({ label, value, onChange, min, max, step = 1, className = '', suffix }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; className?: string; suffix?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type="number"
          className="input font-mono"
          value={Number.isFinite(value) ? value : ''}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
        />
        {suffix && <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-faint">{suffix}</span>}
      </div>
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, className = '', mono = true }: { label: string; value: string; onChange: (s: string) => void; placeholder?: string; className?: string; mono?: boolean }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input id={id} className={`input ${mono ? 'font-mono' : ''}`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function Select<T extends string>({ label, value, onChange, options, className = '', ariaLabel }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string; ariaLabel?: string }) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      <select id={id} aria-label={ariaLabel} className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm text-muted">
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-5 w-9 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line'}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </button>
      {label}
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border border-line bg-bg2 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)} className={`tab ${value === o.value ? 'tab-active' : ''}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ProgressBar({ value, className = '', tone = 'accent', label }: { value: number; className?: string; tone?: 'accent' | 'ok' | 'warn' | 'err'; label?: string }) {
  const bg = { accent: 'bg-accent', ok: 'bg-ok', warn: 'bg-warn', err: 'bg-err' }[tone];
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-line ${className}`} role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={`h-full rounded-full ${bg} transition-[width] duration-500`} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function PageHeader({ num, title, blurb, children }: { num?: string; title: string; blurb?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {num && <div className="kicker mb-2">Module {num}</div>}
        <h1 className="text-2xl font-semibold text-fg md:text-3xl">{title}</h1>
        {blurb && <p className="mt-2 max-w-2xl text-sm text-muted md:text-base">{blurb}</p>}
      </div>
      {children}
    </div>
  );
}

export function Badge({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'accent' | 'ok' | 'warn' | 'err' | 'violet' }) {
  const cls = { default: 'border-line text-muted', accent: 'border-accent/40 text-accent bg-accent/10', ok: 'border-ok/40 text-ok bg-ok/10', warn: 'border-warn/40 text-warn bg-warn/10', err: 'border-err/40 text-err bg-err/10', violet: 'border-accent2/40 text-accent2 bg-accent2/10' }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{children}</span>;
}

export function KV({ k, v }: { k: ReactNode; v: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line/50 py-1.5 text-sm last:border-0">
      <span className="text-muted">{k}</span>
      <span className="font-mono text-fg">{v}</span>
    </div>
  );
}
