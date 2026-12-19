import { Check, Copy } from 'lucide-react';
import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { Badge } from '@/components/common/ui';

const MonacoView = lazy(() => import('./MonacoView'));

class Boundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function Pseudocode({ lines, active, className = '' }: { lines: string[]; active?: number; className?: string }) {
  return (
    <ol className={`overflow-x-auto rounded-xl border border-line bg-bg2 py-2 font-mono text-[12.5px] leading-6 ${className}`} aria-label="Pseudocode">
      {lines.map((l, i) => (
        <li key={i} aria-current={active === i + 1 ? 'step' : undefined} className={`flex whitespace-pre px-2 transition-colors ${active === i + 1 ? 'kv-active-line text-fg' : 'border-l-[3px] border-transparent text-muted'}`}>
          <span className="mr-3 w-5 shrink-0 select-none text-right text-faint">{i + 1}</span>
          <span>{l}</span>
        </li>
      ))}
    </ol>
  );
}

type Tab = 'pseudo' | 'c' | 'python';

/**
 * Left panel of the Code Execution Studio: pseudocode (synchronised with the simulation),
 * plus educational C and Python implementations shown in Monaco.
 */
export function CodeStudio({ pseudocode, c, python, activeLine, height = 340 }: { pseudocode: string[]; c: string; python: string; activeLine?: number; height?: number }) {
  const [tab, setTab] = useState<Tab>('pseudo');
  const [copied, setCopied] = useState(false);
  const text = tab === 'pseudo' ? pseudocode.join('\n') : tab === 'c' ? c : python;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  const fallback = <pre className="overflow-auto rounded-xl border border-line bg-bg2 p-3 font-mono text-xs" style={{ maxHeight: height }}>{text}</pre>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" className="inline-flex gap-1 rounded-xl border border-line bg-bg2 p-1">
          {(
            [
              ['pseudo', 'Pseudocode'],
              ['c', 'C'],
              ['python', 'Python'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'tab-active' : ''}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {tab !== 'pseudo' && <Badge tone="warn">Educational code · not executed</Badge>}
          <button className="btn-subtle py-1" onClick={copy} aria-label="Copy code">
            {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      {tab === 'pseudo' ? (
        <Pseudocode lines={pseudocode} active={activeLine} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line">
          <Boundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <MonacoView code={text} language={tab === 'c' ? 'cpp' : 'python'} height={height} />
            </Suspense>
          </Boundary>
        </div>
      )}
    </div>
  );
}
