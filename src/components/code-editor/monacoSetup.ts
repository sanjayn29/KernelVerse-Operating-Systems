import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/languages/definitions/cpp/register';
import 'monaco-editor/languages/definitions/python/register';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import { loader } from '@monaco-editor/react';

declare global {
  interface Window {
    MonacoEnvironment?: { getWorker: (id: string, label: string) => Worker };
  }
}

// Bundle Monaco locally (no CDN) so KernelVerse works fully offline.
self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

monaco.editor.defineTheme('kv-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '6b7a92', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'a78bfa' },
    { token: 'number', foreground: 'fbbf24' },
    { token: 'string', foreground: '34d399' },
  ],
  colors: { 'editor.background': '#101826', 'editor.lineHighlightBackground': '#151e2d', 'editorLineNumber.foreground': '#4b5a72' },
});
monaco.editor.defineTheme('kv-light', {
  base: 'vs',
  inherit: true,
  rules: [{ token: 'comment', foreground: '7b8aa0', fontStyle: 'italic' }],
  colors: { 'editor.background': '#f8fafc' },
});

export { monaco };
