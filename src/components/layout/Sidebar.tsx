import { ChevronsLeft, ChevronsRight, Cpu, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { MODULES, NAV_EXTRA } from '@/content/modules';
import { useSettings } from '@/stores/settings';
import { useProgress, moduleProgress } from '@/stores/progress';

function Item({ to, num, title, Icon, collapsed, progress, onNavigate }: { to: string; num: string; title: string; Icon: React.ComponentType<{ size?: number }>; collapsed: boolean; progress?: number; onNavigate?: () => void }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onNavigate}
      title={collapsed ? `${num} — ${title}` : undefined}
      className={({ isActive }) =>
        `group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition-colors ${isActive ? 'bg-accent/10 font-semibold text-accent' : 'text-muted hover:bg-card2 hover:text-fg'}`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <span className="absolute left-0 top-1.5 h-[calc(100%-12px)] w-[2px] rounded bg-accent" />}
          <Icon size={16} />
          {!collapsed && (
            <>
              <span className="w-5 shrink-0 font-mono text-[10px] text-faint">{num}</span>
              <span className="min-w-0 flex-1 truncate">{title}</span>
              {progress !== undefined && progress > 0 && (
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${progress >= 1 ? 'bg-ok' : 'bg-warn'}`} title={progress >= 1 ? 'Completed' : 'In progress'} />
              )}
            </>
          )}
        </>
      )}
    </NavLink>
  );
}

export function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const collapsedSetting = useSettings((s) => s.sidebarCollapsed);
  const toggle = useSettings((s) => s.toggleSidebar);
  const progress = useProgress();
  const collapsed = collapsedSetting && !mobileOpen;
  const [overview, playground, assessment] = NAV_EXTRA;
  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-line bg-bg2/95 backdrop-blur transition-[width,transform] duration-300 ${collapsed ? 'w-[68px]' : 'w-[264px]'} ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      aria-label="Primary navigation"
    >
      <div className={`flex h-16 shrink-0 items-center gap-2.5 px-4 ${collapsed ? 'justify-center px-0' : ''}`}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/40 bg-accent/10 text-accent shadow-glow">
          <Cpu size={18} />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-display text-[17px] font-bold tracking-tight">
              Kernel<span className="text-accent">Verse</span>
            </div>
            <div className="font-mono text-[9px] uppercase tracking-[0.18em] text-faint">OS Visual Learning Studio</div>
          </div>
        )}
        <button className="icon-btn lg:hidden" onClick={onClose} aria-label="Close navigation">
          <X size={18} />
        </button>
      </div>
      <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
        <Item to={overview.path} num={overview.num} title={overview.title} Icon={overview.icon} collapsed={collapsed} onNavigate={onClose} />
        {!collapsed && <div className="kicker px-2.5 pb-1 pt-3">Learn</div>}
        {MODULES.map((m) => (
          <Item key={m.id} to={m.path} num={m.num} title={m.short} Icon={m.icon} collapsed={collapsed} progress={moduleProgress(progress, m.id)} onNavigate={onClose} />
        ))}
        {!collapsed && <div className="kicker px-2.5 pb-1 pt-3">Practice</div>}
        {[playground, assessment].map((n) => (
          <Item key={n.path} to={n.path} num={n.num} title={n.title} Icon={n.icon} collapsed={collapsed} onNavigate={onClose} />
        ))}
      </nav>
      <div className="hidden shrink-0 border-t border-line p-2.5 lg:block">
        <button className="btn-subtle hidden w-full justify-center lg:flex" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronsRight size={16} /> : <><ChevronsLeft size={16} /> Collapse</>}
        </button>
      </div>
    </aside>
  );
}
