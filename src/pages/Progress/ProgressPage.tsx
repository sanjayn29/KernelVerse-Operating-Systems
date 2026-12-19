import { MODULES } from '@/content/modules';
import { moduleProgress, useProgress } from '@/stores/progress';

export default function ProgressPage() {
  const progress = useProgress();
  return (
    <section>
      <h1 className="mb-4 text-3xl font-semibold">My Learning Progress</h1>
      <ul className="card card-pad space-y-3">
        {MODULES.map(({ id, title }) => (
          <li key={id} className="flex items-center justify-between gap-4">
            <span>{title}</span>
            <span>{Math.round(moduleProgress(progress, id) * 100)}%</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
