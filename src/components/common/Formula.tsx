import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useMemo } from 'react';

/** Renders a KaTeX formula. Input is authored by KernelVerse (not user HTML). */
export function Formula({ tex, block = false, className = '' }: { tex: string; block?: boolean; className?: string }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, { displayMode: block, throwOnError: false, strict: 'ignore' });
    } catch {
      return tex;
    }
  }, [tex, block]);
  return <span className={`${block ? 'block overflow-x-auto py-1' : ''} ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
