import { ArrowRight, BookOpen, GraduationCap, Terminal } from 'lucide-react';
import { motion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { Card } from '@/components/common/ui';
import { ALL_SIMULATIONS, MODULES, moduleById } from '@/content/modules';
import { useProgress, recommendedNext } from '@/stores/progress';

const FEATURED = ['scheduling:scheduler', 'deadlocks:banker', 'virtual-memory:replacement', 'synchronization:philosophers', 'disk:disk-sim', 'memory:allocation'];

export default function OverviewPage() {
  const p = useProgress();
  const next = recommendedNext(p);

  return (
    <div className="space-y-6">
      <section className="card grid-bg relative overflow-hidden p-5 md:p-8">
        <div className="kicker mb-3 flex items-center gap-2"><span className="live-dot" /> Interactive OS learning studio · sys://kernelverse</div>
        <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="text-3xl font-bold leading-tight md:text-5xl">
          Explore the World Inside Your <span className="text-accent">Operating System.</span>
        </motion.h1>
        <p className="mt-4 max-w-xl text-muted md:text-lg">Discover how processes execute, memory is allocated, resources are managed, and hardware communicates through interactive visual simulations.</p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to={next ? `${moduleById(next.module).path}?stage=${next.stage}` : '/fundamentals'} className="btn-primary" data-testid="start-learning"><BookOpen size={16} /> {p.visits.length ? 'Continue Learning' : 'Start Learning'} <ArrowRight size={16} /></Link>
          <Link to="/playground" className="btn-ghost"><Terminal size={16} /> Explore Playground</Link>
          <Link to="/assessment" className="btn-ghost"><GraduationCap size={16} /> Take Assessment</Link>
        </div>
      </section>

      <nav aria-labelledby="roadmap-title" className="card p-5 md:p-8">
        <p className="kicker">Interactive learning roadmap</p>
        <h2 id="roadmap-title" className="mt-1 mb-5 text-2xl font-semibold">
          Your path through the kernel
        </h2>
        <ol className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {MODULES.map(({ id, num, path, short }) => (
            <li key={id}>
              <Link
                to={path}
                className="group flex h-full items-center gap-3 rounded-xl border border-line px-4 py-3 hover:border-accent hover:bg-card2"
              >
                <span className="shrink-0 font-mono text-sm text-accent">{num}</span>
                <span className="flex-1 font-semibold">{short}</span>
                <ArrowRight size={15} aria-hidden="true" className="text-faint group-hover:text-accent" />
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <Card kicker="Featured simulations" title="Try these first">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURED.map((k) => {
            const s = ALL_SIMULATIONS.find((x) => x.key === k)!;
            const m = moduleById(s.module);
            return (
              <Link key={k} to={`${m.path}?stage=${s.stage}`} className="rounded-xl border border-line p-3 transition-colors hover:border-accent/60 hover:bg-card2">
                <m.icon size={18} className="text-accent" />
                <div className="mt-2 text-sm font-semibold">{s.title}</div>
                <div className="text-xs text-muted">{m.short}</div>
              </Link>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
