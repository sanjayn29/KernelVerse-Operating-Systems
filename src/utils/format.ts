export const round = (n: number, d = 2): number => {
  if (!Number.isFinite(n)) return n;
  const f = 10 ** d;
  return Math.round(n * f) / f;
};

export const fmt = (n: number, d = 2): string => {
  if (!Number.isFinite(n)) return '—';
  const r = round(n, d);
  return Number.isInteger(r) ? String(r) : r.toFixed(d).replace(/0+$/, '').replace(/\.$/, '');
};

export const pct = (n: number, d = 1): string => `${fmt(n * 100, d)}%`;

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);

export const avg = (xs: number[]): number => (xs.length ? sum(xs) / xs.length : 0);

export function parseIntList(text: string): { values: number[]; errors: string[] } {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  const values: number[] = [];
  const errors: string[] = [];
  for (const p of parts) {
    if (!/^-?\d+$/.test(p)) errors.push(`"${p}" is not a whole number`);
    else values.push(Number(p));
  }
  return { values, errors };
}

export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export const isInt = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n);

export const dateKey = (d = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
