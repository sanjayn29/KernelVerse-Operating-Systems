import { Keyboard, X } from 'lucide-react';
import { MotionConfig } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPalette } from './CommandPalette';
import { KernelGuidePanel } from './KernelGuidePanel';
import { useSettings } from '@/stores/settings';
import { useProgress } from '@/stores/progress';
import { useGuide } from '@/stores/guide';
import { MODULES, NAV_EXTRA } from '@/content/modules';
import { getActiveTheater } from '@/hooks/useActiveTheater';
import { SPEEDS } from '@/components/concept-theater/ConceptTheater';

const isTyping = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || !!t.closest('.monaco-editor');
};

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileNav, setMobileNav] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const theme = useSettings((s) => s.theme);
  const presentation = useSettings((s) => s.presentation);
  const setPresentation = useSettings((s) => s.setPresentation);
  const reduceMotion = useSettings((s) => s.reduceMotion);
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const showcase = useSettings((s) => s.showcase);
  const revealAnswers = useSettings((s) => s.revealAnswers);
  const setSettings = useSettings((s) => s.set);
  const recordVisit = useProgress((p) => p.recordVisit);
  const addSeconds = useProgress((p) => p.addSeconds);
  const setModule = useGuide((g) => g.setModule);
  const { pathname } = useLocation();

  // Theme with smooth transition
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', theme === 'dark');
    root.classList.toggle('light', theme === 'light');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#080D16' : '#F6F8FB');
    const t = setTimeout(() => root.classList.remove('theme-transition'), 400);
    return () => clearTimeout(t);
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('present', presentation);
  }, [presentation]);
  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduceMotion === 'always');
  }, [reduceMotion]);

  // Route bookkeeping: visits + KernelGuide context
  useEffect(() => {
    const mod = MODULES.find((m) => m.path === pathname);
    const extra = NAV_EXTRA.find((n) => n.path === pathname);
    setModule(mod?.id ?? null);
    if (mod) recordVisit(pathname, mod.title);
    else if (extra && pathname !== '/') recordVisit(pathname, extra.title);
    window.scrollTo({ top: 0 });
    setMobileNav(false);
  }, [pathname, recordVisit, setModule]);

  // Learning time: counted only while the tab is visible
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') addSeconds(15);
    }, 15000);
    return () => window.clearInterval(id);
  }, [addSeconds]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        setPaletteOpen(true);
      } else if (e.key === '?') setHelpOpen((h) => !h);
      else if (e.key === 'Escape') {
        setHelpOpen(false);
        if (presentation) setPresentation(false);
      } else if (presentation) {
        const th = getActiveTheater();
        if (!th) return;
        if (document.activeElement && (document.activeElement as HTMLElement).closest('[data-testid^="theater-"]')) return; // handled locally
        if (e.key === ' ') {
          e.preventDefault();
          th.pb.toggle();
        } else if (e.key === 'ArrowRight') th.pb.next();
        else if (e.key === 'ArrowLeft') th.pb.prev();
        else if (e.key.toLowerCase() === 'r') th.pb.replay();
        else if (e.key.toLowerCase() === 'f') th.fullscreen();
        else if (e.key === '+' || e.key === '=') th.pb.setSpeed(SPEEDS[Math.min(SPEEDS.length - 1, SPEEDS.indexOf(th.pb.speed) + 1)] ?? th.pb.speed);
        else if (e.key === '-') th.pb.setSpeed(SPEEDS[Math.max(0, SPEEDS.indexOf(th.pb.speed) - 1)] ?? th.pb.speed);
        else if (e.key.toLowerCase() === 'h') setSettings({ revealAnswers: !useSettings.getState().revealAnswers });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [presentation, setPresentation, setSettings]);

  const hasShowcase = showcase.institution || showcase.course || showcase.faculty.length;

  return (
    <MotionConfig reducedMotion={reduceMotion === 'always' ? 'always' : 'user'}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-black">
        Skip to content
      </a>
      {!presentation && <Sidebar mobileOpen={mobileNav} onClose={() => setMobileNav(false)} />}
      {mobileNav && <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setMobileNav(false)} aria-hidden />}
      <div className={`min-h-screen transition-[padding] duration-300 ${presentation ? '' : collapsed ? 'lg:pl-[68px]' : 'lg:pl-[264px]'}`}>
        <Topbar onMenu={() => setMobileNav(true)} onSearch={() => setPaletteOpen(true)} />
        {presentation && (
          <div className="no-print flex flex-wrap items-center gap-3 border-b border-accent/30 bg-accent/10 px-5 py-2 text-sm" role="region" aria-label="Presentation mode controls">
            <span className="font-semibold text-accent">Presentation mode</span>
            {hasShowcase ? (
              <span className="text-muted">
                {[showcase.course, showcase.institution, showcase.department].filter(Boolean).join(' · ')}
                {showcase.faculty.length > 0 && ` — ${showcase.faculty.map((f) => f.name).join(', ')}`}
              </span>
            ) : null}
            <span className="hidden text-xs text-muted md:inline">Space play/pause · ←/→ step · +/− speed · R reset · F fullscreen · H hide/reveal answers · Esc exit</span>
            <label className="ml-auto inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={revealAnswers} onChange={(e) => setSettings({ revealAnswers: e.target.checked })} /> Reveal answers
            </label>
            <button className="btn-ghost py-1" onClick={() => setPresentation(false)}>
              <X size={14} /> Exit
            </button>
          </div>
        )}
        <main id="main" className={`mx-auto w-full px-3 py-5 md:px-6 md:py-7 ${presentation ? 'max-w-[1600px]' : 'max-w-[1400px]'}`}>
          {children}
        </main>
        {pathname !== '/' && (
          <footer className="mx-auto max-w-[1400px] px-3 md:px-6 pb-8 text-xs text-faint">
            KernelVerse runs entirely in your browser. Progress is stored locally on this device. Press <kbd className="rounded border border-line px-1">?</kbd> for keyboard shortcuts.
          </footer>
        )}
      </div>
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <KernelGuidePanel />
      {helpOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4" onClick={() => setHelpOpen(false)} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
          <div className="card card-pad w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold"><Keyboard size={18} /> Keyboard shortcuts</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {[
                ['Ctrl K or /', 'Global search'],
                ['?', 'Toggle this help'],
                ['Space / K', 'Play or pause the focused theater'],
                ['← / →', 'Previous / next step'],
                ['Home / End', 'First / last step'],
                ['F', 'Fullscreen theater'],
                ['Presentation: + / −', 'Change speed'],
                ['Presentation: R', 'Replay'],
                ['Presentation: H', 'Hide / reveal answers'],
                ['Esc', 'Close dialogs, exit presentation'],
              ].map(([k, v]) => (
                <div key={k} className="contents">
                  <dt><kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">{k}</kbd></dt>
                  <dd className="text-muted">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </MotionConfig>
  );
}
