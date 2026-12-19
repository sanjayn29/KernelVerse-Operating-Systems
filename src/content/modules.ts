import type { LucideIcon } from 'lucide-react';
import { BookOpen, Boxes, Cpu, Database, Disc, FolderTree, GraduationCap, HardDrive, KeyRound, LayoutDashboard, Lock, Network, Printer, Shield, Terminal, Trophy, Workflow } from 'lucide-react';

export type ModuleId =
  | 'fundamentals'
  | 'processes'
  | 'scheduling'
  | 'threads'
  | 'synchronization'
  | 'deadlocks'
  | 'memory'
  | 'virtual-memory'
  | 'file-systems'
  | 'disk'
  | 'io'
  | 'security'
  | 'virtualization';

export type StageId = 'learn' | 'watch' | 'experiment' | 'code' | 'analyze' | 'quiz';

export const STAGES: { id: StageId; label: string; short: string }[] = [
  { id: 'learn', label: 'Learn the Concept', short: 'Learn' },
  { id: 'watch', label: 'Watch the Animation', short: 'Watch' },
  { id: 'experiment', label: 'Interactive Experiment', short: 'Experiment' },
  { id: 'code', label: 'Code & Execution', short: 'Code' },
  { id: 'analyze', label: 'Analyze the Results', short: 'Analyze' },
  { id: 'quiz', label: 'Test Your Knowledge', short: 'Quiz' },
];

export interface SimulationInfo {
  id: string;
  title: string;
  stage: StageId;
}

export interface ModuleInfo {
  id: ModuleId;
  num: string;
  path: string;
  title: string;
  short: string;
  icon: LucideIcon;
  blurb: string;
  simulations: SimulationInfo[];
  achievement: string;
}

export const MODULES: ModuleInfo[] = [
  {
    id: 'fundamentals', num: '01', path: '/fundamentals', title: 'Operating System Fundamentals', short: 'OS Fundamentals', icon: BookOpen,
    blurb: 'What an OS does, kernel types, user vs kernel mode, system calls, interrupts and booting.',
    simulations: [
      { id: 'boot', title: 'Boot Process Theater', stage: 'watch' },
      { id: 'syscall', title: 'System Call Simulator', stage: 'experiment' },
      { id: 'interrupt', title: 'Interrupt Simulator', stage: 'experiment' },
      { id: 'kernel-arch', title: 'Kernel Architecture Comparison', stage: 'analyze' },
    ],
    achievement: 'Kernel Explorer',
  },
  {
    id: 'processes', num: '02', path: '/process-management', title: 'Process Management', short: 'Processes', icon: Workflow,
    blurb: 'Processes, PCBs, the five-state model, context switching, IPC, zombies and orphans.',
    simulations: [
      { id: 'lifecycle', title: 'Process Lifecycle Theater', stage: 'experiment' },
      { id: 'pcb', title: 'PCB Inspector', stage: 'experiment' },
      { id: 'context-switch', title: 'Context Switching Animation', stage: 'watch' },
      { id: 'fork-tree', title: 'Fork, Zombie & Orphan Lab', stage: 'analyze' },
    ],
    achievement: 'Process Architect',
  },
  {
    id: 'scheduling', num: '03', path: '/cpu-scheduling', title: 'CPU Scheduling Visual Studio', short: 'CPU Scheduling', icon: Cpu,
    blurb: 'Nine real scheduling algorithms with animated execution, Gantt charts and metric comparison.',
    simulations: [
      { id: 'scheduler', title: 'Scheduling Studio', stage: 'experiment' },
      { id: 'gantt', title: 'Dynamic Gantt Chart', stage: 'watch' },
      { id: 'sched-compare', title: 'Algorithm Comparison', stage: 'analyze' },
      { id: 'sched-stress', title: 'Workload Stress Test (Web Worker)', stage: 'analyze' },
    ],
    achievement: 'Scheduling Master',
  },
  {
    id: 'threads', num: '04', path: '/threads', title: 'Threads and Multithreading', short: 'Threads', icon: Network,
    blurb: 'Threads vs processes, threading models, concurrency vs parallelism on multicore CPUs.',
    simulations: [
      { id: 'multicore', title: 'Multicore CPU Simulator', stage: 'experiment' },
      { id: 'thread-models', title: 'Threading Models Lab', stage: 'experiment' },
      { id: 'amdahl', title: "Amdahl's Law Explorer", stage: 'analyze' },
    ],
    achievement: 'Thread Controller',
  },
  {
    id: 'synchronization', num: '05', path: '/synchronization', title: 'Process Synchronization', short: 'Synchronization', icon: Lock,
    blurb: 'Race conditions, mutexes, semaphores, Peterson, producer–consumer, readers–writers, philosophers.',
    simulations: [
      { id: 'race', title: 'Race Condition Simulator', stage: 'experiment' },
      { id: 'producer-consumer', title: 'Producer–Consumer Simulator', stage: 'experiment' },
      { id: 'philosophers', title: 'Dining Philosophers', stage: 'experiment' },
      { id: 'peterson', title: "Peterson's Algorithm Trace", stage: 'code' },
      { id: 'readers-writers', title: 'Readers–Writers Lab', stage: 'analyze' },
    ],
    achievement: 'Thread Controller',
  },
  {
    id: 'deadlocks', num: '06', path: '/deadlocks', title: 'Deadlock Management', short: 'Deadlocks', icon: Shield,
    blurb: 'Coffman conditions, resource allocation graphs, prevention, avoidance (Banker’s) and detection.',
    simulations: [
      { id: 'rag', title: 'Resource Allocation Graph', stage: 'experiment' },
      { id: 'banker', title: "Banker's Algorithm", stage: 'experiment' },
      { id: 'banker-request', title: 'Resource Request Checker', stage: 'analyze' },
    ],
    achievement: 'Deadlock Detective',
  },
  {
    id: 'memory', num: '07', path: '/memory', title: 'Memory Management', short: 'Memory', icon: Database,
    blurb: 'Address binding, contiguous allocation, fragmentation, compaction, paging and segmentation.',
    simulations: [
      { id: 'allocation', title: 'Memory Allocation Studio', stage: 'experiment' },
      { id: 'paging', title: 'Paging Translator', stage: 'experiment' },
      { id: 'segmentation', title: 'Segmentation Simulator', stage: 'experiment' },
      { id: 'fit-compare', title: 'Fit Strategy Comparison', stage: 'analyze' },
    ],
    achievement: 'Memory Architect',
  },
  {
    id: 'virtual-memory', num: '08', path: '/virtual-memory', title: 'Virtual Memory', short: 'Virtual Memory', icon: HardDrive,
    blurb: 'Demand paging, page faults, six replacement algorithms, Belady’s anomaly, TLB and thrashing.',
    simulations: [
      { id: 'replacement', title: 'Page Replacement Studio', stage: 'experiment' },
      { id: 'belady', title: "Belady's Anomaly Demo", stage: 'analyze' },
      { id: 'tlb', title: 'TLB Simulator', stage: 'experiment' },
      { id: 'working-set', title: 'Working Set & Thrashing', stage: 'analyze' },
    ],
    achievement: 'Paging Expert',
  },
  {
    id: 'file-systems', num: '09', path: '/file-systems', title: 'File Systems', short: 'File Systems', icon: FolderTree,
    blurb: 'Files, directories, inodes, allocation methods, free-space management and permissions.',
    simulations: [
      { id: 'vfs', title: 'Virtual File Explorer', stage: 'experiment' },
      { id: 'file-alloc', title: 'File Allocation Simulator', stage: 'experiment' },
      { id: 'alloc-compare', title: 'Allocation Comparison', stage: 'analyze' },
    ],
    achievement: 'Storage Strategist',
  },
  {
    id: 'disk', num: '10', path: '/disk-scheduling', title: 'Disk Scheduling', short: 'Disk Scheduling', icon: Disc,
    blurb: 'FCFS, SSTF, SCAN, C-SCAN, LOOK and C-LOOK on an animated mechanical disk.',
    simulations: [
      { id: 'disk-sim', title: 'Mechanical Disk Simulator', stage: 'experiment' },
      { id: 'disk-compare', title: 'Six-Algorithm Comparison', stage: 'analyze' },
    ],
    achievement: 'Storage Strategist',
  },
  {
    id: 'io', num: '11', path: '/io', title: 'Input/Output Management', short: 'I/O', icon: Printer,
    blurb: 'Controllers, drivers, programmed I/O, interrupts, DMA, buffering, caching and spooling.',
    simulations: [
      { id: 'io-transfer', title: 'PIO vs Interrupt vs DMA', stage: 'experiment' },
      { id: 'spooler', title: 'Printer Spooling Simulator', stage: 'experiment' },
    ],
    achievement: 'Storage Strategist',
  },
  {
    id: 'security', num: '12', path: '/security', title: 'Protection and Security', short: 'Security', icon: KeyRound,
    blurb: 'Authentication, authorization, access matrices, UNIX permissions and privilege isolation.',
    simulations: [
      { id: 'permissions', title: 'Permission Management Simulator', stage: 'experiment' },
      { id: 'access-matrix', title: 'Access Control Matrix', stage: 'experiment' },
      { id: 'scenarios', title: 'Permission Error Scenarios', stage: 'analyze' },
    ],
    achievement: 'KernelVerse Master',
  },
  {
    id: 'virtualization', num: '13', path: '/virtualization', title: 'Virtualization', short: 'Virtualization', icon: Boxes,
    blurb: 'Hypervisors, VMs, CPU and memory virtualization, and containers vs virtual machines.',
    simulations: [
      { id: 'vm-lab', title: 'Virtual Machine Lab', stage: 'experiment' },
      { id: 'containers', title: 'Containers vs VMs', stage: 'analyze' },
    ],
    achievement: 'Virtualization Engineer',
  },
];

export const moduleById = (id: ModuleId): ModuleInfo => MODULES.find((m) => m.id === id)!;

export const NAV_EXTRA = [
  { num: '00', path: '/', title: 'Overview', icon: LayoutDashboard },
  { num: '14', path: '/playground', title: 'KernelVerse Playground', icon: Terminal },
  { num: '15', path: '/assessment', title: 'Assessment Center', icon: GraduationCap },
  { num: '16', path: '/progress', title: 'My Learning Progress', icon: Trophy },
] as const;

export const ALL_SIMULATIONS = MODULES.flatMap((m) => m.simulations.map((s) => ({ ...s, module: m.id, key: `${m.id}:${s.id}` })));

