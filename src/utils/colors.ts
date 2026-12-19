/** Consistent process colours, chosen for contrast on both dark and light surfaces. */
export const PROCESS_COLORS = [
  '#22D3EE', '#A78BFA', '#34D399', '#FBBF24', '#FB7185', '#60A5FA',
  '#F472B6', '#4ADE80', '#F97316', '#2DD4BF', '#C084FC', '#FACC15',
];

export function colorFor(id: string, order?: string[]): string {
  if (order) {
    const i = order.indexOf(id);
    if (i >= 0) return PROCESS_COLORS[i % PROCESS_COLORS.length];
  }
  const m = /\d+/.exec(id);
  if (m) return PROCESS_COLORS[(Number(m[0]) - 1 + PROCESS_COLORS.length * 10) % PROCESS_COLORS.length];
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PROCESS_COLORS[h % PROCESS_COLORS.length];
}
