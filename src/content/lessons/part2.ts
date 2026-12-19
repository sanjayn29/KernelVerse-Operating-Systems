import type { Lesson } from '../types';

export const synchronization: Lesson = {
  module: 'synchronization',
  intro: {
    beginner: 'When threads share data, the result can depend on who runs first. Synchronisation tools make threads take turns on shared data so results are always correct.',
    intermediate: 'A critical section is code that accesses shared data. A correct solution needs mutual exclusion, progress and bounded waiting. Tools include mutex locks, semaphores, monitors and condition variables, built on atomic hardware instructions.',
    advanced: 'Classic problems — bounded buffer, readers–writers and dining philosophers — model real coordination patterns. Software-only solutions such as Peterson’s algorithm prove the concept but assume sequential consistency; modern CPUs reorder memory accesses, so real implementations rely on atomic instructions and memory barriers.',
  },
  topics: [
    { id: 'cs', title: 'Critical Section', beginner: 'The part of code that touches shared data.', intermediate: 'Structure: entry section → critical section → exit section → remainder section.', advanced: 'A solution must satisfy mutual exclusion, progress and bounded waiting.' },
    { id: 'race', title: 'Race Condition', beginner: 'The result depends on the timing of threads.', intermediate: 'counter++ compiles to load, add, store; interleaving these can lose updates.', advanced: 'Data races are undefined behaviour in C/C++ memory models.' },
    { id: 'mutex-ex', title: 'Mutual Exclusion', beginner: 'Only one thread at a time in the critical section.', intermediate: 'Enforced with locks or by disabling interrupts on a single core.', advanced: 'Disabling interrupts does not work on multiprocessors; atomic test-and-set or compare-and-swap is needed.' },
    { id: 'mutex', title: 'Mutex', beginner: 'A lock: acquire before entering, release after leaving.', intermediate: 'Spinlocks busy-wait; blocking mutexes put the thread to sleep.', advanced: 'Spinlocks are good for very short critical sections on multicore systems.' },
    { id: 'semaphore', title: 'Semaphore', beginner: 'A counter with two atomic operations: wait (P) and signal (V).', intermediate: 'wait decrements or blocks when zero; signal increments or wakes a waiter.', advanced: 'Misuse (wrong order of waits) easily causes deadlock.' },
    { id: 'binary', title: 'Binary Semaphore', beginner: 'A semaphore that is only 0 or 1.', intermediate: 'Behaves like a lock but can be signalled by a different thread.', advanced: 'Mutexes have ownership; binary semaphores do not.' },
    { id: 'counting', title: 'Counting Semaphore', beginner: 'Counts available units of a resource.', intermediate: 'Initialised to N to allow up to N concurrent users (e.g. buffer slots).', advanced: 'The bounded buffer uses two counting semaphores (empty, full) plus a mutex.' },
    { id: 'monitor', title: 'Monitors', beginner: 'A language construct where only one thread runs inside at a time.', intermediate: 'Condition variables (wait/signal) let threads wait inside the monitor.', advanced: 'Signal-and-wait (Hoare) vs signal-and-continue (Mesa) semantics; Mesa requires while-loops around wait.' },
    { id: 'peterson', title: "Peterson's Algorithm", beginner: 'A two-process software solution using flags and a turn variable.', intermediate: 'Satisfies mutual exclusion, progress and bounded waiting.', advanced: 'Breaks on modern hardware without memory fences due to instruction reordering.' },
    { id: 'pc', title: 'Producer–Consumer Problem', beginner: 'Producers fill a buffer, consumers empty it.', intermediate: 'empty = N, full = 0, mutex = 1; producers wait(empty), consumers wait(full).', advanced: 'Swapping wait(mutex) and wait(empty) in the producer can deadlock.' },
    { id: 'rw', title: 'Readers–Writers Problem', beginner: 'Many readers may share; a writer needs exclusive access.', intermediate: 'Reader-preference starves writers; writer-preference may starve readers.', advanced: 'Read-write locks implement both policies; fair versions queue requests in order.' },
    { id: 'dp', title: 'Dining Philosophers Problem', beginner: 'Five philosophers share five forks; each needs two to eat.', intermediate: 'Picking up the left fork first can lead to deadlock when everyone does it together.', advanced: 'Fixes: resource ordering, picking both forks atomically, or allowing at most four at the table.' },
  ],
  definitions: [
    { term: 'Atomic operation', def: 'An operation that completes without interruption.' },
    { term: 'Busy waiting', def: 'Looping while waiting for a condition (spinning).' },
    { term: 'Bounded waiting', def: 'A limit on how many times others can enter before a waiting thread does.' },
  ],
  analogy: {
    title: 'Semaphore as a parking lot',
    story: 'A parking lot with 10 spaces has a display showing free spaces. Each car entering decrements it; when it shows 0, new cars wait at the gate. A car leaving increments it and lets one waiting car in.',
    mapping: [['Free-space display', 'Semaphore value'], ['Entering', 'wait() / P()'], ['Leaving', 'signal() / V()'], ['Queue at the gate', 'Semaphore wait queue']],
    limits: 'The lot cannot stop a car from parking without checking the display — similarly, semaphores only work if every thread uses them correctly.',
  },
  examples: ['Database locks protect rows from concurrent updates.', 'Bank balance updates must be atomic.', 'Message queues between microservices behave like bounded buffers.'],
  pros: ['Correct results regardless of timing', 'Coordination of producers and consumers'],
  cons: ['Overhead and reduced parallelism', 'Risk of deadlock, starvation and priority inversion'],
  misconceptions: [
    { myth: 'If a race condition did not appear in testing, the code is correct.', truth: 'Races depend on rare interleavings; absence in tests proves nothing.' },
    { myth: 'counter++ is atomic.', truth: 'It is a read–modify–write sequence of separate instructions.' },
    { myth: 'A semaphore and a mutex are identical.', truth: 'A mutex has an owner; a counting semaphore tracks multiple units.' },
  ],
};

export const deadlocks: Lesson = {
  module: 'deadlocks',
  intro: {
    beginner: 'A deadlock happens when processes wait for each other forever, each holding something another needs.',
    intermediate: 'Four conditions must hold at once (Coffman): mutual exclusion, hold and wait, no preemption, circular wait. The OS can prevent, avoid, or detect and recover from deadlock — or ignore it (the “ostrich” approach used by most desktop OSes).',
    advanced: 'Resource Allocation Graphs model the state: with single-instance resources a cycle means deadlock; with multiple instances a cycle is necessary but not sufficient, so graph reduction (the detection algorithm) is needed. The Banker’s algorithm avoids deadlock by only granting requests that keep the system in a safe state.',
  },
  topics: [
    { id: 'deadlock', title: 'Deadlock', beginner: 'A set of processes permanently blocked, each waiting for another.', intermediate: 'Different from starvation, where a process could proceed but keeps being overtaken.', advanced: 'Deadlocks can involve any reusable resource: locks, devices, memory, database rows.' },
    { id: 'me', title: 'Mutual Exclusion', beginner: 'At least one resource can be used by only one process at a time.', intermediate: 'Unavoidable for inherently non-shareable resources like printers or mutexes.', advanced: 'Spooling makes some devices appear shareable, removing this condition.' },
    { id: 'hw', title: 'Hold and Wait', beginner: 'A process holds a resource while waiting for another.', intermediate: 'Prevent by requesting all resources at once, or releasing before requesting.', advanced: 'Leads to poor utilisation and possible starvation.' },
    { id: 'np', title: 'No Preemption', beginner: 'Resources cannot be forcibly taken away.', intermediate: 'Prevent by preempting resources whose state can be saved (CPU, memory).', advanced: 'Not practical for locks or printers mid-job.' },
    { id: 'cw', title: 'Circular Wait', beginner: 'A cycle of processes each waiting for the next.', intermediate: 'Prevent by numbering resources and requesting them in increasing order.', advanced: 'Lock ordering is the most common prevention technique in real kernels (lockdep in Linux checks it).' },
    { id: 'rag', title: 'Resource Allocation Graph', beginner: 'A diagram of who holds and who wants which resource.', intermediate: 'Request edge P→R, assignment edge R→P; dots inside R are instances.', advanced: 'Claim edges (dashed) are used by the avoidance variant for single-instance resources.' },
    { id: 'prevention', title: 'Deadlock Prevention', beginner: 'Design rules so one Coffman condition can never hold.', intermediate: 'Simple but often wastes resources.', advanced: 'Resource ordering is cheap and widely used; the others are rarely practical.' },
    { id: 'avoidance', title: 'Deadlock Avoidance', beginner: 'Check each request and only grant it if the system stays safe.', intermediate: 'Requires each process to declare its maximum need in advance.', advanced: 'Banker’s algorithm runs in O(m·n²) per request.' },
    { id: 'detection', title: 'Deadlock Detection', beginner: 'Let deadlocks happen, then find them.', intermediate: 'Wait-for graph cycle detection (single instance) or the detection algorithm (multiple instances).', advanced: 'How often to run detection trades overhead against how long deadlocks persist.' },
    { id: 'recovery', title: 'Deadlock Recovery', beginner: 'Break the deadlock by stopping a process or taking a resource.', intermediate: 'Terminate all deadlocked processes or one at a time; or preempt resources with rollback.', advanced: 'Victim selection weighs priority, progress made and resources held; avoid always picking the same victim (starvation).' },
    { id: 'banker', title: "Banker's Algorithm", beginner: 'Like a careful banker who only lends money if every customer can still be paid eventually.', intermediate: 'Uses Available, Max, Allocation and Need = Max − Allocation; finds a safe sequence.', advanced: 'Unsafe ≠ deadlocked: an unsafe state may lead to deadlock; a safe state guarantees it can be avoided.' },
  ],
  definitions: [
    { term: 'Safe state', def: 'There exists an order in which every process can obtain its maximum need and finish.' },
    { term: 'Safe sequence', def: 'An order ⟨P_i, …⟩ in which each process’s Need ≤ Available + resources released by earlier processes.' },
    { term: 'Need', def: 'Max − Allocation: what a process may still request.' },
  ],
  analogy: {
    title: 'Gridlock at an intersection',
    story: 'Four cars enter a four-way intersection at once; each occupies one quadrant and needs the next one to proceed. No one can move — a circular wait.',
    mapping: [['Car', 'Process'], ['Road quadrant', 'Resource'], ['Occupying a quadrant while waiting', 'Hold and wait'], ['Cars cannot be lifted away', 'No preemption'], ['Each waits for the next', 'Circular wait']],
    limits: 'Traffic police can reverse a car; in an OS, preempting a lock usually means aborting the process.',
  },
  examples: ['Two threads locking mutexes A then B, and B then A.', 'Database transactions waiting on each other’s row locks (databases detect and abort one).', 'Dining philosophers with left-first fork picking.'],
  pros: ['Avoidance guarantees no deadlock without strict prevention rules.', 'Detection allows high utilisation.'],
  cons: ['Avoidance needs maximum claims in advance.', 'Recovery loses work.', 'Prevention reduces concurrency.'],
  misconceptions: [
    { myth: 'A cycle in a RAG always means deadlock.', truth: 'Only when each resource has a single instance.' },
    { myth: 'An unsafe state is a deadlock.', truth: 'Unsafe means deadlock is possible, not certain.' },
    { myth: 'Deadlock and starvation are the same.', truth: 'Starved processes could run; deadlocked ones never can without intervention.' },
  ],
  formulas: [
    { name: 'Need matrix', tex: 'Need_{ij} = Max_{ij} - Allocation_{ij}', explain: 'Remaining claim of process i for resource j.' },
    { name: 'Safety check', tex: 'Need_i \\le Work \\Rightarrow Work \\leftarrow Work + Allocation_i', explain: 'A process that can finish releases everything it holds.' },
  ],
};

export const memory: Lesson = {
  module: 'memory',
  intro: {
    beginner: 'Programs must be in main memory (RAM) to run. The OS decides where each program goes, keeps programs from touching each other’s memory, and tries not to waste space.',
    intermediate: 'Programs use logical addresses that the MMU translates to physical addresses. Contiguous allocation places each process in one block (first/best/worst/next fit) but suffers from fragmentation. Paging splits memory into fixed-size frames; segmentation splits it into logical, variable-size segments.',
    advanced: 'Paging eliminates external fragmentation but adds internal fragmentation (last page) and page-table overhead, mitigated by multi-level/inverted tables and TLBs. Segmentation matches program structure and supports per-segment protection, but suffers external fragmentation; x86 historically combined both.',
  },
  topics: [
    { id: 'logical', title: 'Logical Address', beginner: 'The address a program thinks it is using.', intermediate: 'Generated by the CPU; also called a virtual address.', advanced: 'Each process has its own logical address space starting at 0.' },
    { id: 'physical', title: 'Physical Address', beginner: 'The real location in RAM.', intermediate: 'Seen by the memory unit after MMU translation.', advanced: 'Relocation register: physical = logical + base, checked against a limit register.' },
    { id: 'binding', title: 'Address Binding', beginner: 'Deciding the actual memory location of program code and data.', intermediate: 'Can happen at compile time, load time or execution time.', advanced: 'Execution-time binding (needs MMU hardware) lets the OS move processes, enabling compaction and swapping.' },
    { id: 'contiguous', title: 'Contiguous Memory Allocation', beginner: 'Each process gets one continuous block of memory.', intermediate: 'Holes are filled with first fit, best fit, worst fit or next fit.', advanced: 'First fit and best fit generally beat worst fit in utilisation; first fit is fastest.' },
    { id: 'fixed', title: 'Fixed Partitioning', beginner: 'Memory is split into fixed-size partitions in advance.', intermediate: 'Simple, but a small process wastes the rest of its partition.', advanced: 'Limits the degree of multiprogramming to the number of partitions.' },
    { id: 'variable', title: 'Variable Partitioning', beginner: 'Each process gets exactly the space it needs.', intermediate: 'Creates holes of various sizes as processes come and go.', advanced: '50-percent rule: with first fit, about half as many holes as allocated blocks exist (≈ one-third of memory unusable).' },
    { id: 'internal', title: 'Internal Fragmentation', beginner: 'Wasted space inside an allocated block.', intermediate: 'Occurs with fixed partitions and the last page in paging.', advanced: 'Average waste with paging is half a page per process.' },
    { id: 'external', title: 'External Fragmentation', beginner: 'Enough total free memory, but split into pieces too small to use.', intermediate: 'Occurs with variable partitioning and segmentation.', advanced: 'Solutions: compaction, paging, or non-contiguous allocation.' },
    { id: 'compaction', title: 'Compaction', beginner: 'Sliding processes together to merge free space.', intermediate: 'Requires execution-time binding; costs copying time.', advanced: 'The OS chooses which blocks to move to minimise the copied bytes.' },
    { id: 'paging', title: 'Paging', beginner: 'Memory is divided into equal pages (logical) and frames (physical).', intermediate: 'Address = page number + offset; the page table maps pages to frames.', advanced: 'With page size 2^n, the low n bits are the offset; hierarchical page tables avoid giant contiguous tables.' },
    { id: 'segmentation', title: 'Segmentation', beginner: 'Memory is divided into logical parts: code, data, stack, heap.', intermediate: 'Address = (segment, offset); the segment table holds base and limit.', advanced: 'Offset ≥ limit causes a trap (segmentation fault); segments can have different protection bits.' },
  ],
  definitions: [
    { term: 'MMU', def: 'Memory Management Unit: hardware that translates logical to physical addresses.' },
    { term: 'Hole', def: 'A block of free memory.' },
    { term: 'Frame', def: 'A fixed-size block of physical memory.' },
    { term: 'Page table', def: 'Per-process table mapping page numbers to frame numbers.' },
  ],
  analogy: {
    title: 'Paging as numbered book pages',
    story: 'A book is split into numbered pages that can be stored on any free shelf slot. An index card says “page 3 is on shelf slot 17”. To find line 20 of page 3, look up the slot and count 20 lines down.',
    mapping: [['Book page', 'Page'], ['Shelf slot', 'Frame'], ['Index card', 'Page table'], ['Line within the page', 'Offset']],
    limits: 'Real page tables are consulted by hardware on every access, so they must be fast — that is why TLBs exist.',
  },
  examples: ['x86-64 uses 4 KiB pages with four-level page tables (five-level on newer CPUs).', 'A segmentation fault in C means accessing memory the process may not use.'],
  pros: ['Protection between processes', 'Efficient use of RAM (paging)', 'Relocation and sharing'],
  cons: ['Fragmentation', 'Translation overhead', 'Page-table memory'],
  misconceptions: [
    { myth: 'Paging has no fragmentation.', truth: 'It removes external fragmentation but still has internal fragmentation in the last page.' },
    { myth: 'Best fit always uses memory best.', truth: 'Best fit leaves many tiny unusable holes; results depend on workload.' },
    { myth: 'Logical addresses equal physical addresses.', truth: 'Only without an MMU or with identity mapping.' },
  ],
  formulas: [
    { name: 'Page number', tex: 'p = \\left\\lfloor \\frac{LA}{\\text{page size}} \\right\\rfloor', explain: 'Upper bits of the logical address.' },
    { name: 'Offset', tex: 'd = LA \\bmod \\text{page size}', explain: 'Lower bits of the logical address.' },
    { name: 'Physical address', tex: 'PA = f \\times \\text{page size} + d', explain: 'f = frame number from the page table.' },
    { name: 'Segmentation', tex: 'PA = base_s + d \\quad (d < limit_s)', explain: 'Otherwise trap: addressing error.' },
  ],
};

export const virtualMemory: Lesson = {
  module: 'virtual-memory',
  intro: {
    beginner: 'Virtual memory lets programs use more memory than physically installed by keeping only the needed parts in RAM and the rest on disk.',
    intermediate: 'With demand paging, a page is loaded only when referenced. Referencing a non-resident page causes a page fault; if memory is full, a replacement algorithm chooses a victim page. A TLB caches recent translations to keep address translation fast.',
    advanced: 'Effective access time is dominated by the page-fault rate because a fault costs milliseconds versus nanoseconds for memory. Stack algorithms like LRU and OPT never suffer Belady’s anomaly; FIFO can. Thrashing occurs when the total working set exceeds available frames; working-set or page-fault-frequency schemes control the degree of multiprogramming.',
  },
  topics: [
    { id: 'vm', title: 'Virtual Memory', beginner: 'An illusion of a large private memory for every process.', intermediate: 'Separates logical memory from physical memory; parts live on disk (swap).', advanced: 'Enables sharing, copy-on-write, memory-mapped files and larger address spaces than RAM.' },
    { id: 'demand', title: 'Demand Paging', beginner: 'Load a page only when it is first used.', intermediate: 'Valid–invalid bits in the page table mark resident pages.', advanced: 'Pure demand paging starts with zero pages resident; locality of reference keeps fault rates low.' },
    { id: 'fault', title: 'Page Faults', beginner: 'A trap when a needed page is not in RAM.', intermediate: 'Steps: trap → check validity → find free frame → read page from disk → update table → restart instruction.', advanced: 'Minor faults (page already in memory, e.g. in page cache) are cheap; major faults need disk I/O.' },
    { id: 'replacement', title: 'Page Replacement', beginner: 'Choosing which page to evict when memory is full.', intermediate: 'FIFO, OPT, LRU, LFU, Second Chance and Clock.', advanced: 'A dirty bit avoids writing back unmodified victims; OPT is the theoretical lower bound.' },
    { id: 'tlb', title: 'Translation Lookaside Buffer', beginner: 'A tiny, fast cache of recent page translations.', intermediate: 'TLB hit: no page-table access needed; miss: walk the page table and cache the result.', advanced: 'ASIDs avoid flushing the TLB on context switches; TLB reach = entries × page size.' },
    { id: 'thrashing', title: 'Thrashing', beginner: 'The system spends more time swapping pages than doing work.', intermediate: 'Caused by too many processes for the available frames; CPU utilisation collapses.', advanced: 'Fix by reducing multiprogramming or giving processes their working-set size.' },
    { id: 'ws', title: 'Working Set', beginner: 'The pages a process has used recently.', intermediate: 'W(t, Δ) = distinct pages referenced in the last Δ references.', advanced: 'If Σ |W_i| > total frames, thrashing will occur; suspend a process.' },
    { id: 'eat', title: 'Effective Memory Access Time', beginner: 'The average time to access memory, including TLB misses and faults.', intermediate: 'EAT = h(t + m) + (1 − h)(t + 2m) for a single-level page table.', advanced: 'With faults: EAT = (1 − p)·ma + p·(fault service time); even p = 0.001 can slow memory by 40×.' },
  ],
  definitions: [
    { term: 'Reference string', def: 'The sequence of pages a process accesses.' },
    { term: 'Belady’s anomaly', def: 'More frames causing more page faults (possible with FIFO).' },
    { term: 'Hit ratio', def: 'Fraction of references satisfied without a miss.' },
  ],
  analogy: {
    title: 'Desk and storage room',
    story: 'Your desk holds only a few books (RAM). Others stay in a storage room (disk). When you need a book that isn’t on the desk, you fetch it — and if the desk is full, you must take one back. A sticky note listing where recent books are kept is your TLB.',
    mapping: [['Desk', 'Physical memory frames'], ['Storage room', 'Swap space / disk'], ['Fetching a book', 'Page fault service'], ['Choosing a book to return', 'Replacement algorithm'], ['Sticky note', 'TLB']],
    limits: 'Fetching a book takes seconds; a page fault is roughly 100,000× slower than a memory access — far worse than the analogy suggests.',
  },
  examples: ['Opening many browser tabs on a low-RAM laptop leads to heavy swapping.', 'Linux uses an approximation of LRU with active/inactive lists.', 'Windows uses working-set trimming per process.'],
  pros: ['Programs larger than RAM', 'More processes in memory', 'Faster process start (load on demand)'],
  cons: ['Page faults are very expensive', 'Thrashing risk', 'Complex hardware and OS support'],
  misconceptions: [
    { myth: 'Adding frames always reduces page faults.', truth: 'With FIFO, Belady’s anomaly can increase faults.' },
    { myth: 'LRU is what operating systems implement exactly.', truth: 'Exact LRU is too expensive; OSes approximate it with reference bits (Clock).' },
    { myth: 'A TLB miss is a page fault.', truth: 'A TLB miss just requires a page-table walk; a page fault means the page is not in memory at all.' },
  ],
  formulas: [
    { name: 'EAT with TLB', tex: 'EAT = h(t + m) + (1-h)(t + 2m)', explain: 'h = TLB hit ratio, t = TLB time, m = memory time (single-level table).' },
    { name: 'EAT with page faults', tex: 'EAT = (1-p)\\cdot ma + p \\cdot s_{fault}', explain: 'p = page-fault rate, s = fault service time.' },
    { name: 'Hit ratio', tex: 'h = \\frac{\\text{hits}}{\\text{references}}', explain: 'Fault ratio = 1 − h.' },
  ],
};
