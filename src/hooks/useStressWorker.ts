import { useCallback, useEffect, useRef, useState } from 'react';
import type { StressRequest, StressResponse } from '@/engines/worker';

/** Runs the scheduling stress test in a Web Worker (falls back to the main thread if workers are unavailable). */
export function useStressWorker() {
  const worker = useRef<Worker | null>(null);
  const [result, setResult] = useState<StressResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => () => worker.current?.terminate(), []);
  const run = useCallback(async (req: StressRequest) => {
    setBusy(true);
    setError(null);
    try {
      if (typeof Worker !== 'undefined') {
        worker.current ??= new Worker(new URL('../engines/worker.ts', import.meta.url), { type: 'module' });
        const w = worker.current;
        const res = await new Promise<StressResponse>((resolve, reject) => {
          w.onmessage = (e: MessageEvent<StressResponse>) => resolve(e.data);
          w.onerror = (e) => reject(new Error(e.message || 'Worker failed'));
          w.postMessage(req);
        });
        setResult(res);
      } else {
        const { stress } = await import('@/engines/worker');
        setResult(stress(req));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);
  return { run, result, busy, error };
}
