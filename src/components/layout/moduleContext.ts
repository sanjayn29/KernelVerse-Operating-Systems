import { createContext, useContext } from 'react';
import type { ModuleId, StageId } from '@/content/modules';

export interface ModuleCtx {
  module: ModuleId;
  complete: (stage: StageId) => void;
  /** Record that an experiment ran; also completes the Experiment stage. */
  experiment: (simId: string) => void;
}

export const ModuleContext = createContext<ModuleCtx | null>(null);

export function useModuleCtx(): ModuleCtx {
  const c = useContext(ModuleContext);
  if (!c) throw new Error('useModuleCtx must be used inside a ModuleLayout');
  return c;
}
