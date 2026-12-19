import Editor, { type OnMount } from '@monaco-editor/react';
import { useEffect, useRef } from 'react';
import './monacoSetup';
import { useSettings } from '@/stores/settings';

type Ed = Parameters<OnMount>[0];

export default function MonacoView({ code, language, activeLine, height = 320 }: { code: string; language: string; activeLine?: number; height?: number }) {
  const theme = useSettings((s) => s.theme);
  const edRef = useRef<Ed | null>(null);
  const decRef = useRef<string[]>([]);

  const applyLine = () => {
    const ed = edRef.current;
    if (!ed) return;
    const model = ed.getModel();
    if (!model) return;
    decRef.current = ed.deltaDecorations(
      decRef.current,
      activeLine && activeLine <= model.getLineCount() ? [{ range: { startLineNumber: activeLine, startColumn: 1, endLineNumber: activeLine, endColumn: 1 }, options: { isWholeLine: true, className: 'kv-active-line' } }] : [],
    );
    if (activeLine) ed.revealLineInCenterIfOutsideViewport(activeLine);
  };

  useEffect(applyLine);

  return (
    <Editor
      height={height}
      language={language}
      value={code}
      theme={theme === 'dark' ? 'kv-dark' : 'kv-light'}
      onMount={(ed) => {
        edRef.current = ed;
        applyLine();
      }}
      options={{ readOnly: true, minimap: { enabled: false }, fontFamily: 'JetBrains Mono Variable, monospace', fontSize: 13, lineNumbersMinChars: 3, scrollBeyondLastLine: false, renderLineHighlight: 'none', domReadOnly: true, wordWrap: 'on', automaticLayout: true }}
      loading={<pre className="p-3 font-mono text-xs text-muted">Loading editor…</pre>}
    />
  );
}
