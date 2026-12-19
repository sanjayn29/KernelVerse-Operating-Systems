import type { ModuleId } from '../modules';
import type { Lesson } from '../types';
import { fundamentals, processes, scheduling, threads } from './part1';
import { deadlocks, memory, synchronization, virtualMemory } from './part2';
import { disk, fileSystems, io, security, virtualization } from './part3';

export const LESSONS: Record<ModuleId, Lesson> = {
  fundamentals,
  processes,
  scheduling,
  threads,
  synchronization,
  deadlocks,
  memory,
  'virtual-memory': virtualMemory,
  'file-systems': fileSystems,
  disk,
  io,
  security,
  virtualization,
};
