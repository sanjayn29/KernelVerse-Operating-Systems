import { useSettings } from '@/stores/settings';

export default function SettingsPage() {
  const { theme, toggleTheme, reduceMotion, set } = useSettings();
  return (
    <section>
      <h1 className="mb-4 text-3xl font-semibold">Settings</h1>
      <div className="card card-pad flex flex-wrap items-center gap-6">
        <button className="btn-ghost" onClick={toggleTheme}>Theme: {theme}</button>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={reduceMotion === 'always'}
            onChange={event => set({ reduceMotion: event.target.checked ? 'always' : 'system' })} />
          Always reduce motion
        </label>
      </div>
    </section>
  );
}
