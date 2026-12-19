/** Browser-only export helpers. Nothing leaves the user's machine. */

export function download(filename: string, content: Blob | string, mime = 'text/plain'): void {
  const blob = typeof content === 'string' ? new Blob([content], { type: mime }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = (v: unknown): string => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function toCSV(rows: Record<string, unknown>[], columns?: string[]): string {
  if (!rows.length) return '';
  const cols = columns ?? Object.keys(rows[0]);
  return [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
}

export function downloadCSV(filename: string, rows: Record<string, unknown>[], columns?: string[]): void {
  download(filename, toCSV(rows, columns), 'text/csv');
}

export function downloadJSON(filename: string, data: unknown): void {
  download(filename, JSON.stringify(data, null, 2), 'application/json');
}

export function readJSONFile(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return reject(new Error('No file selected.'));
      if (f.size > 2_000_000) return reject(new Error('File is too large.'));
      const r = new FileReader();
      r.onload = () => {
        try {
          resolve(JSON.parse(String(r.result)));
        } catch {
          reject(new Error('The file is not valid JSON.'));
        }
      };
      r.onerror = () => reject(new Error('Could not read the file.'));
      r.readAsText(f);
    };
    input.click();
  });
}

/** Rasterises an SVG element (with inline colours) to PNG. */
export async function svgToPng(svg: SVGSVGElement, filename: string, scale = 2, background = '#080D16'): Promise<void> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const { width, height } = svg.getBoundingClientRect();
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  // Resolve CSS variables so the exported image keeps its colours
  const cs = getComputedStyle(document.documentElement);
  const xml = new XMLSerializer().serializeToString(clone).replace(/var\((--[\w-]+)\)/g, (_, v: string) => cs.getPropertyValue(v).trim() || '#888');
  const img = new Image();
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  await new Promise<void>((res, rej) => {
    img.onload = () => res();
    img.onerror = () => rej(new Error('Could not render the chart image.'));
    img.src = url;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(url);
  canvas.toBlob((b) => b && download(filename, b, 'image/png'), 'image/png');
}

export interface ReportSection {
  heading: string;
  lines?: string[];
  table?: { columns: string[]; rows: (string | number)[][] };
}

/** jsPDF's built-in fonts are Latin-1 only: map common symbols to ASCII. */
export function pdfSafe(s: string): string {
  const map: Record<string, string> = { '→': '->', '←': '<-', '≤': '<=', '≥': '>=', '≠': '!=', '×': 'x', '−': '-', '–': '-', '—': '-', '⟨': '<', '⟩': '>', '…': '...', '⌊': 'floor(', '⌋': ')', 'µ': 'u', '·': '-', '✓': 'OK', '✗': 'X', '∅': '{}', 'Δ': 'delta' };
  return s.replace(/[^\x00-\xff]/g, (c) => map[c] ?? '?');
}

/** Generates a simple, clean PDF experiment report with jsPDF (loaded on demand). */
export async function downloadPDF(filename: string, title: string, sections: ReportSection[]): Promise<void> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  let y = M;
  const ensure = (h: number) => {
    if (y + h > H - M) {
      doc.addPage();
      y = M;
    }
  };
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(pdfSafe(title), M, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(`KernelVerse experiment report · generated ${new Date().toLocaleString()}`, M, y);
  doc.setTextColor(20);
  y += 24;
  for (const s of sections) {
    ensure(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(pdfSafe(s.heading), M, y);
    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    for (const line of s.lines ?? []) {
      const wrapped = doc.splitTextToSize(pdfSafe(line), W - 2 * M) as string[];
      ensure(wrapped.length * 13);
      doc.text(wrapped, M, y);
      y += wrapped.length * 13;
    }
    if (s.table) {
      const colW = (W - 2 * M) / s.table.columns.length;
      ensure(18);
      doc.setFont('helvetica', 'bold');
      s.table.columns.forEach((c, i) => doc.text(pdfSafe(String(c)), M + i * colW, y));
      y += 14;
      doc.setFont('helvetica', 'normal');
      for (const row of s.table.rows) {
        ensure(14);
        row.forEach((c, i) => doc.text(pdfSafe(String(c)), M + i * colW, y));
        y += 13;
      }
    }
    y += 12;
  }
  doc.save(filename);
}
