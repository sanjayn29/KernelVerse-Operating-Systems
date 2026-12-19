import { Bot, ChevronRight, Menu, Moon, Presentation, Search, Settings, Sun } from 'lucide-react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { MODULES, NAV_EXTRA, STAGES } from '@/content/modules';
import { useSettings } from '@/stores/settings';
import { useGuide } from '@/stores/guide';

export function Topbar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const theme = useSettings((s) => s.theme);
  const toggleTheme = useSettings((s) => s.toggleTheme);
  const presentation = useSettings((s) => s.presentation);
  const setPresentation = useSettings((s) => s.setPresentation);
  const setGuide = useGuide((g) => g.setOpen);
  const guideOpen = useGuide((g) => g.open);
  const mod = MODULES.find((m) => pathname.startsWith(m.path) && m.path !== '/');
  const extra = NAV_EXTRA.find((n) => n.path === pathname);
  const stage = STAGES.find((s) => s.id === params.get('stage'));
  const crumbs = [mod ? `${mod.num} · ${mod.short}` : extra ? extra.title : pathname === '/settings' ? 'Settings' : 'Overview', ...(mod ? [stage?.short ?? 'Learn'] : [])];
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-bg/85 px-3 backdrop-blur md:px-6">
      <button className="icon-btn lg:hidden" onClick={onMenu} aria-label="Open navigation">
        <Menu size={19} />
      </button>
      <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm text-muted sm:flex">
        <Link to="/" className="hover:text-fg">KernelVerse</Link>
        {crumbs.map((c, i) => (
          <span key={i} className="flex min-w-0 items-center gap-1.5">
            <ChevronRight size={14} className="shrink-0 text-faint" />
            <span className={`truncate ${i === crumbs.length - 1 ? 'font-medium text-fg' : ''}`}>{c}</span>
          </span>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1 md:gap-1.5">
        <button onClick={onSearch} className="flex h-9 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm text-muted hover:text-fg" aria-label="Search (Ctrl+K)" data-testid="search-button">
          <Search size={15} />
          <span className="hidden md:inline">Search</span>
          <kbd className="hidden rounded border border-line px-1 font-mono text-[10px] md:inline">Ctrl K</kbd>
        </button>
        <button className={`icon-btn ${guideOpen ? 'text-accent2' : ''}`} onClick={() => setGuide(!guideOpen)} aria-label="Open KernelGuide" title="KernelGuide teaching assistant" data-testid="guide-button">
          <Bot size={18} />
        </button>
        <button className="icon-btn" onClick={toggleTheme} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title="Toggle theme" data-testid="theme-toggle">
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button className={`icon-btn ${presentation ? 'bg-accent/15 text-accent' : ''}`} onClick={() => setPresentation(!presentation)} aria-pressed={presentation} aria-label="Presentation mode" title="Faculty presentation mode (P)" data-testid="presentation-toggle">
          <Presentation size={18} />
        </button>
        <Link to="/settings" className="icon-btn" aria-label="Settings" title="Settings">
          <Settings size={18} />
        </Link>
      </div>
    </header>
  );
}
