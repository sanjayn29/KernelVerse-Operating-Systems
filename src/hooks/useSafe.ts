import { useMemo } from 'react';

/** Runs a computation and captures thrown validation errors instead of crashing the UI. */
export function useSafe<T>(fn: () => T, deps: unknown[]): { value: T | null; error: string | null } {
  return useMemo(() => {
    try {
      return { value: fn(), error: null };
    } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : String(e) };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
