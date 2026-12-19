import { forwardRef } from 'react';
import type { Segment } from '@/engines/scheduling';
import { colorFor } from '@/utils/colors';

interface Props {
  segments: Segment[];
  order: string[];
  upTo?: number;
  selected?: number | null;
  onSelect?: (i: number) => void;
  height?: number;
}

/** SVG Gantt chart drawn with explicit colours so it can be exported to PNG. */
export const GanttChart = forwardRef<SVGSVGElement, Props>(function GanttChart({ segments, order, upTo, selected, onSelect, height = 64 }, ref) {
  const end = Math.max(1, ...segments.map((s) => s.end));
  const W = 900;
  const pad = 14;
  const scale = (W - pad * 2) / end;
  const visible = segments.map((s) => ({ ...s, end: upTo === undefined ? s.end : Math.min(s.end, upTo) })).filter((s) => s.end > s.start);
  const ticks = new Set<number>([0, end, ...segments.flatMap((s) => [s.start, s.end])]);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${height + 26}`} className="h-auto w-full" role="img" aria-label="Gantt chart">
      <rect x="0" y="0" width={W} height={height + 26} fill="transparent" />
      {visible.map((s, i) => {
        const x = pad + s.start * scale;
        const w = Math.max(1, (s.end - s.start) * scale);
        const fill = s.pid === 'IDLE' ? '#334155' : s.pid === 'CS' ? '#78350f' : colorFor(s.pid, order);
        const isSel = selected === i;
        return (
          <g key={i} onClick={() => onSelect?.(i)} className={onSelect ? 'cursor-pointer' : ''} role={onSelect ? 'button' : undefined} aria-label={`${s.pid} from ${s.start} to ${s.end}`}>
            <rect x={x} y={6} width={w} height={height - 12} rx={4} fill={fill} fillOpacity={s.pid === 'IDLE' ? 0.5 : 0.9} stroke={isSel ? '#ffffff' : '#0b1220'} strokeWidth={isSel ? 2.5 : 1} />
            {w > 22 && <text x={x + w / 2} y={height / 2 + 4} textAnchor="middle" fontSize="13" fontWeight="700" fill={s.pid === 'IDLE' ? '#cbd5e1' : s.pid === 'CS' ? '#fde68a' : '#06101c'} fontFamily="JetBrains Mono Variable, monospace">{s.pid === 'CS' ? 'cs' : s.pid === 'IDLE' ? 'idle' : s.pid}</text>}
          </g>
        );
      })}
      {[...ticks].filter((t) => upTo === undefined || t <= upTo).sort((a, b) => a - b).map((t) => (
        <text key={t} x={pad + t * scale} y={height + 18} textAnchor="middle" fontSize="11" fill="#8a9bb4" fontFamily="JetBrains Mono Variable, monospace">{t}</text>
      ))}
    </svg>
  );
});
