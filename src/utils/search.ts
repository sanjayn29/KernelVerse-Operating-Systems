import { MODULES, NAV_EXTRA } from '@/content/modules';
import { LESSONS } from '@/content/lessons';

export interface SearchItem {
  title: string;
  subtitle: string;
  path: string;
  kind: 'module' | 'topic' | 'simulation' | 'page';
  text: string;
}

export const SEARCH_INDEX: SearchItem[] = [
  ...NAV_EXTRA.map((n) => ({ title: n.title, subtitle: `Section ${n.num}`, path: n.path, kind: 'page' as const, text: n.title.toLowerCase() })),
  { title: 'Settings', subtitle: 'Preferences, faculty showcase, data', path: '/settings', kind: 'page', text: 'settings preferences theme faculty showcase export import reset' },
  ...MODULES.map((m) => ({ title: m.title, subtitle: `Module ${m.num}`, path: m.path, kind: 'module' as const, text: `${m.title} ${m.blurb}`.toLowerCase() })),
  ...MODULES.flatMap((m) => m.simulations.map((s) => ({ title: s.title, subtitle: `${m.short} · simulation`, path: `${m.path}?stage=${s.stage}`, kind: 'simulation' as const, text: `${s.title} ${m.title}`.toLowerCase() }))),
  ...MODULES.flatMap((m) => LESSONS[m.id].topics.map((t) => ({ title: t.title, subtitle: `${m.short} · topic`, path: `${m.path}?stage=learn&topic=${t.id}`, kind: 'topic' as const, text: `${t.title} ${t.beginner}`.toLowerCase() }))),
];

export function search(query: string, limit = 12): SearchItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return SEARCH_INDEX.filter((i) => i.kind === 'module' || i.kind === 'page').slice(0, limit);
  const words = q.split(/\s+/);
  return SEARCH_INDEX.map((item) => {
    const title = item.title.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (title.startsWith(w)) score += 6;
      else if (title.includes(w)) score += 4;
      else if (item.text.includes(w)) score += 1;
      else return { item, score: -1 };
    }
    if (item.kind === 'module') score += 1;
    return { item, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.item);
}
