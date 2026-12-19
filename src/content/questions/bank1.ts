import type { Difficulty, Question, QuestionType } from '../types';
import type { ModuleId } from '../modules';

export const mk = (module: ModuleId) => (n: number, type: QuestionType, difficulty: Difficulty, prompt: string, options: string[] | null, answer: number, explanation: string, extra: Partial<Question> = {}): Question => ({
  id: `${module}-${n}`,
  module,
  type,
  difficulty,
  prompt,
  options: type === 'tf' ? ['True', 'False'] : options ?? undefined,
  answer,
  explanation,
  ...extra,
});

const f = mk('fundamentals');
export const fundamentalsQ: Question[] = [
  f(1, 'mcq', 'beginner', 'Which component of the OS is always resident in memory and runs in privileged mode?', ['Shell', 'Kernel', 'Compiler', 'File manager'], 1, 'The kernel is the privileged core of the OS. The shell, compiler and file manager are ordinary user programs.'),
  f(2, 'tf', 'beginner', 'A system call is just an ordinary function call into a library.', null, 1, 'False. A system call executes a trap instruction that switches the CPU to kernel mode; library wrappers only prepare the arguments.'),
  f(3, 'mcq', 'beginner', 'What happens when a user-mode program executes a privileged instruction?', ['It runs normally', 'The CPU traps to the operating system', 'The computer reboots', 'It is ignored silently'], 1, 'The hardware detects the privilege violation and raises a trap (exception); the OS typically terminates the program.'),
  f(4, 'mcq', 'intermediate', 'Which ordering of the boot sequence is correct?', ['Bootloader → Firmware → Kernel → Services', 'Firmware → Bootloader → Kernel → System services → UI', 'Kernel → Firmware → Bootloader → UI', 'Firmware → Kernel → Bootloader → UI'], 1, 'Firmware (BIOS/UEFI) runs POST and loads the bootloader, which loads the kernel; the kernel starts init/system services, which start the user interface.'),
  f(5, 'mcq', 'intermediate', 'Which kernel design runs device drivers as user-space processes communicating via messages?', ['Monolithic', 'Microkernel', 'Exokernel only', 'Batch kernel'], 1, 'Microkernels keep only minimal services (IPC, scheduling, basic memory) in the kernel; drivers and servers run in user space.'),
  f(6, 'scenario', 'intermediate', 'A faulty network driver crashes. On which kernel design is the rest of the system most likely to keep running?', ['Monolithic kernel', 'Microkernel', 'Both crash equally', 'Neither — drivers cannot crash'], 1, 'In a microkernel the driver is an isolated user-space server that can be restarted; in a monolithic kernel the driver shares the kernel address space and can corrupt it.'),
  f(7, 'mcq', 'beginner', 'Which OS type must guarantee that tasks complete before strict deadlines?', ['Batch', 'Time-sharing', 'Hard real-time', 'Distributed'], 2, 'Hard real-time systems (airbags, pacemakers) treat a missed deadline as a system failure.'),
  f(8, 'mcq', 'intermediate', 'What is the main goal of multiprogramming?', ['Reduce memory usage', 'Keep the CPU busy by running another job while one waits for I/O', 'Allow multiple users to log in', 'Encrypt programs'], 1, 'Multiprogramming overlaps one job’s I/O with another job’s computation to raise CPU utilisation.'),
  f(9, 'predict', 'intermediate', 'A process is running when a disk raises an interrupt. What does the CPU do FIRST after finishing the current instruction?', ['Terminates the process', 'Saves the current state and jumps to the interrupt handler via the vector table', 'Starts the scheduler immediately', 'Ignores it until the process finishes'], 1, 'The CPU saves enough state (PC, flags) to resume later, then transfers control to the handler found in the interrupt vector table.'),
  f(10, 'tf', 'intermediate', 'Time sharing is multiprogramming combined with short CPU time slices for interactive users.', null, 0, 'True. Time sharing adds frequent, timer-driven switching so each user sees quick responses.'),
  f(11, 'mcq', 'advanced', 'Why can a hybrid kernel like Windows NT not simply be called a microkernel?', ['It has no user mode', 'Many services (e.g. file systems, window manager parts) still run in kernel mode', 'It cannot run drivers', 'It does not use system calls'], 1, 'Although NT is structured into components, much of the OS executes in kernel space for performance, which breaks the microkernel principle.'),
  f(12, 'mcq', 'advanced', 'Which mechanism ensures the OS regains control even if a user program enters an infinite loop?', ['System calls', 'Timer interrupt', 'Page table', 'DMA'], 1, 'A hardware timer periodically interrupts the CPU, transferring control to the kernel, which can preempt the looping program.'),
  f(13, 'mcq', 'beginner', 'Which of these is NOT a function of an operating system?', ['Memory management', 'Process scheduling', 'Compiling C programs', 'File management'], 2, 'Compiling is done by a compiler, which is an application program, not an OS function.'),
];

const p = mk('processes');
export const processesQ: Question[] = [
  p(1, 'mcq', 'beginner', 'What is the key difference between a program and a process?', ['A program is running; a process is on disk', 'A program is passive code; a process is a program in execution', 'They are identical', 'A process cannot use memory'], 1, 'A program is a passive file; a process adds execution state: PC, registers, memory and OS bookkeeping.'),
  p(2, 'mcq', 'beginner', 'Which state does a process enter when it requests I/O?', ['Ready', 'Running', 'Waiting', 'Terminated'], 2, 'It cannot use the CPU until the I/O completes, so it moves to Waiting (blocked).'),
  p(3, 'tf', 'intermediate', 'When its I/O completes, a waiting process moves directly to the Running state.', null, 1, 'False. It moves to Ready and must be selected by the scheduler before it runs.'),
  p(4, 'mcq', 'intermediate', 'Which item is NOT normally stored in a Process Control Block?', ['Program counter', 'CPU registers', 'Process state', 'The source code of the program'], 3, 'The PCB stores execution and management state; source code is not part of a running process.'),
  p(5, 'mcq', 'intermediate', 'A context switch saves the state of the old process into:', ['The ready queue', 'Its PCB', 'The disk', 'The TLB'], 1, 'Registers and PC are copied into the old process’s PCB so it can be resumed later.'),
  p(6, 'predict', 'intermediate', 'A program calls fork() once and both processes print "hi". How many times is "hi" printed?', ['1', '2', '3', '4'], 1, 'fork() creates one child; both parent and child continue after the call and print once each → 2 lines.'),
  p(7, 'predict', 'advanced', 'A program executes fork(); fork(); fork(); and then prints once. How many lines are printed?', ['3', '6', '8', '16'], 2, 'Each fork doubles the number of processes: 2³ = 8 processes, each printing once.'),
  p(8, 'mcq', 'intermediate', 'A child has exited but its parent has not called wait(). The child is a:', ['Orphan process', 'Zombie process', 'Daemon', 'Thread'], 1, 'A zombie keeps a process-table entry with its exit status until the parent reaps it.'),
  p(9, 'mcq', 'intermediate', 'What happens to an orphan process on Linux?', ['It is killed immediately', 'It is re-parented to init (PID 1) or a subreaper', 'It becomes a zombie forever', 'It takes over its parent’s PID'], 1, 'init/systemd adopts orphans and reaps them when they exit.'),
  p(10, 'mcq', 'beginner', 'Which transition is caused by a timer interrupt in a preemptive system?', ['Running → Ready', 'Waiting → Ready', 'New → Ready', 'Ready → Running'], 0, 'The quantum expired, so the running process is preempted back to Ready.'),
  p(11, 'scenario', 'advanced', 'Two processes need to exchange large arrays as fast as possible on one machine. Which IPC mechanism is generally fastest?', ['Message passing over sockets', 'Shared memory with synchronisation', 'Writing files to disk', 'Signals'], 1, 'Shared memory avoids copying through the kernel after setup, but the processes must synchronise access themselves.'),
  p(12, 'tf', 'beginner', 'During a context switch no useful user work is performed.', null, 0, 'True. Context-switch time is pure overhead.'),
];

const s = mk('scheduling');
export const schedulingQ: Question[] = [
  s(1, 'numeric', 'beginner', 'FCFS: P1(AT 0, BT 24), P2(0, 3), P3(0, 3) arrive in that order. What is the average waiting time?', null, 17, 'Waiting times are 0, 24 and 27 → (0 + 24 + 27)/3 = 17.'),
  s(2, 'numeric', 'intermediate', 'SJF (non-preemptive), all at t=0, bursts 6, 8, 7, 3. Average waiting time?', null, 7, 'Order: 3, 6, 7, 8 → waits 0, 3, 9, 16 → 28/4 = 7.'),
  s(3, 'numeric', 'advanced', 'SRTF: P1(0,8), P2(1,4), P3(2,9), P4(3,5). Average waiting time?', null, 6.5, 'Gantt: P1 0–1, P2 1–5, P4 5–10, P1 10–17, P3 17–26. Waits: P1 9, P2 0, P3 15, P4 2 → 26/4 = 6.5.', { tolerance: 0.01 }),
  s(4, 'numeric', 'intermediate', 'Round Robin q = 4: P1(0,24), P2(0,3), P3(0,3). What is P1’s waiting time?', null, 6, 'P1 runs 0–4, then P2 4–7 and P3 7–10, then P1 runs to 30 uninterrupted. CT = 30, TAT = 30, WT = 30 − 24 = 6.'),
  s(5, 'mcq', 'beginner', 'Which algorithm can suffer from the convoy effect?', ['FCFS', 'Round Robin', 'SRTF', 'MLFQ'], 0, 'In FCFS, many short jobs can get stuck behind one long CPU-bound job.'),
  s(6, 'mcq', 'intermediate', 'What happens to Round Robin as the time quantum becomes very large?', ['It becomes SJF', 'It behaves like FCFS', 'It becomes priority scheduling', 'It stops preempting only short jobs'], 1, 'If the quantum exceeds every burst, no preemption occurs and processes run in arrival order — FCFS.'),
  s(7, 'mcq', 'intermediate', 'Which algorithm provably minimises average waiting time for jobs that are all available at once?', ['FCFS', 'SJF', 'Round Robin', 'Priority'], 1, 'Running shorter jobs first reduces the waiting of every later job; SJF is optimal for this case.'),
  s(8, 'mcq', 'intermediate', 'What technique prevents starvation in priority scheduling?', ['Thrashing', 'Aging', 'Paging', 'Spooling'], 1, 'Aging gradually raises the priority of processes that have waited long.'),
  s(9, 'numeric', 'advanced', 'HRRN at t = 9: C (arrived 4, burst 4), D (arrived 6, burst 5), E (arrived 8, burst 2). What is the highest response ratio (two decimals)?', null, 2.25, 'R = (W + S)/S. C: (5+4)/4 = 2.25; D: (3+5)/5 = 1.6; E: (1+2)/2 = 1.5 → C with 2.25.', { tolerance: 0.01 }),
  s(10, 'mcq', 'advanced', 'In a Multilevel Feedback Queue, what typically happens to a process that uses its whole time quantum?', ['It is promoted to a higher queue', 'It is demoted to a lower-priority queue', 'It is terminated', 'It stays in the same queue forever'], 1, 'Using the full quantum suggests a CPU-bound process, so it moves down; I/O-bound processes stay high.'),
  s(11, 'tf', 'intermediate', 'Response time and turnaround time are the same metric.', null, 1, 'False. Response time measures the delay until the first run; turnaround measures arrival to completion.'),
  s(12, 'numeric', 'beginner', 'A process arrives at t = 2, has burst 5 and completes at t = 12. What is its waiting time?', null, 5, 'TAT = 12 − 2 = 10; WT = TAT − BT = 10 − 5 = 5.'),
  s(13, 'mcq', 'advanced', 'Why do real systems rarely implement pure SJF?', ['It is unfair to short jobs', 'The length of the next CPU burst is not known in advance', 'It needs a TLB', 'It cannot be non-preemptive'], 1, 'Burst lengths must be predicted (e.g. exponential averaging), which is only an approximation.'),
  s(14, 'scenario', 'intermediate', 'An interactive desktop needs good responsiveness for many short tasks. Which scheduling approach is most suitable?', ['FCFS', 'Non-preemptive SJF', 'Round Robin / MLFQ style time slicing', 'Batch processing'], 2, 'Time slicing bounds how long any task waits for its first CPU access, giving good response time.'),
];

const t = mk('threads');
export const threadsQ: Question[] = [
  t(1, 'mcq', 'beginner', 'Which resource is private to each thread of a process?', ['Heap', 'Global variables', 'Stack', 'Open files'], 2, 'Each thread has its own stack, registers and PC; heap, globals and files are shared.'),
  t(2, 'tf', 'beginner', 'Concurrency requires multiple CPU cores.', null, 1, 'False. Concurrency can be achieved on one core by interleaving; parallelism needs multiple cores.'),
  t(3, 'mcq', 'intermediate', 'In the many-to-one model, what happens when one thread makes a blocking system call?', ['Only that thread blocks', 'The entire process blocks', 'The kernel creates a new kernel thread', 'Nothing'], 1, 'All user threads share one kernel thread; if it blocks in the kernel, no user thread can run.'),
  t(4, 'mcq', 'intermediate', 'Which threading model do Linux and Windows use?', ['Many-to-one', 'One-to-one', 'Many-to-many', 'One-to-many'], 1, 'Each user thread maps to its own kernel thread (NPTL on Linux).'),
  t(5, 'numeric', 'intermediate', "Amdahl's law: serial fraction 25%, 2 cores. What is the maximum speedup?", null, 1.6, 'S = 1 / (0.25 + 0.75/2) = 1 / 0.625 = 1.6.', { tolerance: 0.01 }),
  t(6, 'numeric', 'advanced', "Amdahl's law: serial fraction 10%. What is the speedup limit as cores → ∞?", null, 10, 'As N → ∞, S → 1/s = 1/0.1 = 10.', { tolerance: 0.01 }),
  t(7, 'mcq', 'beginner', 'Why are threads cheaper to create than processes?', ['They have no registers', 'They share the address space of their process', 'They do not run on the CPU', 'They are always user-level'], 1, 'No new address space or page tables are needed; only a stack and thread control block.'),
  t(8, 'predict', 'intermediate', 'Four threads each need 4 units of CPU time and run on 2 cores with perfect parallel scheduling. What is the makespan?', ['4', '8', '12', '16'], 1, 'Total work 16 units ÷ 2 cores = 8 units (no dependencies).'),
  t(9, 'mcq', 'advanced', 'Which statement about user-level threads is TRUE?', ['They can run in parallel on many cores without kernel support', 'Switching between them does not require entering the kernel', 'The kernel schedules each of them', 'They cannot share memory'], 1, 'The thread library switches them in user space, which is very fast — but the kernel is unaware of them.'),
  t(10, 'tf', 'intermediate', 'If one thread causes a segmentation fault, usually the whole process is terminated.', null, 0, 'True. Threads share the address space; the signal terminates the process.'),
  t(11, 'scenario', 'intermediate', 'A GUI freezes while downloading a file. What is the best fix?', ['Add more RAM', 'Move the download to a separate worker thread', 'Use a smaller font', 'Increase the time quantum'], 1, 'A separate thread lets the UI thread keep handling events while the download blocks.'),
  t(12, 'mcq', 'advanced', 'Doubling the core count from 4 to 8 for a program with a large serial portion will most likely:', ['Exactly double the speed', 'Give less than double speedup', 'Halve the speed', 'Have no effect on any program'], 1, 'Amdahl’s law: the serial portion does not speed up, so gains diminish.'),
];
