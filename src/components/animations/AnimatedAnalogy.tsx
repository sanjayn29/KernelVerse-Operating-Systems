import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';

/** Animated mapping from real-world actors to technical concepts. */
export function AnimatedAnalogy({ title, scene, mapping, connection, limitation }: { title: string; scene: string; mapping: [string, string][]; connection: string; limitation: string }) {
  const [run, setRun] = useState(0);
  return (
    <div className="rounded-2xl border border-line bg-card2/50 p-4">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="kicker">Real-world analogy</div>
        <button className="btn-subtle py-0.5 text-xs" onClick={() => setRun((r) => r + 1)}>Replay</button>
      </div>
      <h4 className="font-semibold">{title}</h4>
      <p className="mt-1 text-sm text-muted">{scene}</p>
      <div key={run} className="mt-3 space-y-1.5">
        {mapping.map(([real, tech], i) => (
          <div key={real} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm">
            <motion.span initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.45 }} className="rounded-lg border border-line bg-card px-2.5 py-1.5">{real}</motion.span>
            <motion.span initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.45 + 0.2 }} className="text-accent"><ArrowRight size={16} /></motion.span>
            <motion.span initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.45 + 0.3 }} className="rounded-lg border border-accent/40 bg-accent/10 px-2.5 py-1.5 font-mono text-xs text-accent">{tech}</motion.span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-sm leading-relaxed"><b>Connection:</b> {connection}</p>
      <p className="mt-1 text-sm leading-relaxed text-warn"><b>Limitation:</b> {limitation}</p>
    </div>
  );
}
