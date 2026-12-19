import { Link } from 'react-router-dom';
import { MODULES } from '@/content/modules';

export default function AssessmentPage() {
  return (
    <section>
      <h1 className="mb-4 text-3xl font-semibold">Assessment Center</h1>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MODULES.map(({ id, path, title, icon: Icon }) => (
          <Link key={id} to={path + '?stage=quiz'} className="card card-pad flex items-center gap-3 hover:border-accent">
            <Icon className="shrink-0 text-accent" />
            <span>{title} quiz</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
