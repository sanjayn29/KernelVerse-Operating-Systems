import type { Question } from '../types';
import { mk } from './bank1';

const v = mk('virtual-memory');
export const virtualMemoryQ: Question[] = [
  v(1, 'numeric', 'intermediate', 'Reference string 7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1 with 3 frames. How many page faults does FIFO produce?', null, 15, 'Working through the string with a FIFO queue gives 15 faults (the classic textbook result).'),
  v(2, 'numeric', 'intermediate', 'Same string (7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1), 3 frames, LRU. How many faults?', null, 12, 'LRU yields 12 faults on this string.'),
  v(3, 'numeric', 'advanced', 'Same string, 3 frames, Optimal (OPT). How many faults?', null, 9, 'OPT evicts the page used farthest in the future and gives the minimum: 9 faults.'),
  v(4, 'mcq', 'intermediate', "Belady's anomaly can occur with which algorithm?", ['LRU', 'OPT', 'FIFO', 'All stack algorithms'], 2, 'FIFO is not a stack algorithm; adding frames can increase faults (e.g. 1 2 3 4 1 2 5 1 2 3 4 5: 9 faults with 3 frames, 10 with 4).'),
  v(5, 'numeric', 'intermediate', 'TLB hit ratio 80%, TLB access 20 ns, memory access 100 ns, single-level page table. Effective access time in ns?', null, 140, 'EAT = 0.8 × (20 + 100) + 0.2 × (20 + 200) = 96 + 44 = 140 ns.'),
  v(6, 'tf', 'beginner', 'A TLB miss always means a page fault.', null, 1, 'False. A TLB miss only requires a page-table lookup; a page fault happens when the page is not resident in memory.'),
  v(7, 'mcq', 'beginner', 'What is thrashing?', ['A fast cache', 'Excessive paging that leaves little time for useful work', 'A scheduling algorithm', 'Disk defragmentation'], 1, 'When processes lack enough frames for their working sets, they fault constantly and CPU utilisation collapses.'),
  v(8, 'mcq', 'advanced', 'Which reduces thrashing?', ['Increasing the degree of multiprogramming', 'Suspending processes so the remaining working sets fit in memory', 'Using FIFO replacement', 'Shrinking the TLB'], 1, 'Fewer active processes means each gets enough frames for its working set.'),
  v(9, 'mcq', 'intermediate', 'In the Clock algorithm, what happens when the hand points to a page with reference bit 1?', ['It is evicted', 'The bit is cleared and the hand moves on', 'The page is locked forever', 'A page fault occurs'], 1, 'The page gets a “second chance”: its bit is cleared and it is skipped this time.'),
  v(10, 'numeric', 'advanced', 'Memory access 200 ns, page-fault service 8 ms, fault rate 1 in 1000. EAT in ns (to the nearest whole number)?', null, 8200, 'EAT = 0.999 × 200 + 0.001 × 8,000,000 = 199.8 + 8000 = 8199.8 ≈ 8200 ns.', { tolerance: 1 }),
  v(11, 'mcq', 'beginner', 'Demand paging loads a page:', ['At program start, all pages at once', 'Only when it is first referenced', 'Every second', 'When the disk is idle'], 1, 'Pages are brought into memory lazily, on first access.'),
  v(12, 'predict', 'advanced', 'Working set with Δ = 3 for references 1 2 1 3 4 4 at the final reference is:', ['{1, 2, 3, 4}', '{3, 4}', '{4}', '{1, 3, 4}'], 1, 'The last three references are 3, 4, 4 → distinct pages {3, 4}.'),
];

const fs = mk('file-systems');
export const fileSystemsQ: Question[] = [
  fs(1, 'mcq', 'beginner', 'Where is a file’s name stored in a UNIX file system?', ['In the inode', 'In the directory entry', 'In the first data block', 'In the superblock'], 1, 'Directory entries map names to inode numbers; inodes hold metadata and block pointers but not the name.'),
  fs(2, 'mcq', 'intermediate', 'Which allocation method suffers from external fragmentation?', ['Contiguous', 'Linked', 'Indexed', 'None'], 0, 'Contiguous allocation needs consecutive free blocks, which become scarce as files are created and deleted.'),
  fs(3, 'mcq', 'intermediate', 'Accessing block 50 of a file directly is slowest with:', ['Contiguous allocation', 'Linked allocation', 'Indexed allocation', 'They are equal'], 1, 'Linked allocation must follow 50 pointers from the start; contiguous computes start + 50; indexed reads the index block.'),
  fs(4, 'numeric', 'beginner', 'What octal mode corresponds to rwxr-x---?', null, 750, 'rwx = 7, r-x = 5, --- = 0 → 750.'),
  fs(5, 'tf', 'intermediate', 'Moving a file to another directory on the same file system copies all its data blocks.', null, 1, 'False. Only directory entries change; the inode and data stay where they are.'),
  fs(6, 'mcq', 'intermediate', 'Which free-space technique uses one bit per block?', ['Linked list', 'Grouping', 'Bit vector', 'Counting'], 2, 'A bitmap marks each block as free or used with a single bit.'),
  fs(7, 'mcq', 'advanced', 'What is the overhead of indexed allocation for a small file?', ['None', 'An entire index block even if the file uses one data block', 'A pointer in every data block', 'It needs contiguous space'], 1, 'Each file needs at least one index block, which is wasteful for tiny files.'),
  fs(8, 'mcq', 'beginner', 'Which directory structure allows files to be shared via links but forbids cycles?', ['Single-level', 'Two-level', 'Acyclic graph', 'General graph'], 2, 'Acyclic-graph directories support links while avoiding cycles that complicate traversal and deletion.'),
  fs(9, 'predict', 'intermediate', 'A file with mode 644 owned by alice. User bob (not in alice’s group) tries to write it. Result?', ['Allowed', 'Permission denied', 'File deleted', 'Converted to read-only'], 1, '644 = rw-r--r--; bob falls under “others”, which has only read permission.'),
  fs(10, 'mcq', 'advanced', 'What does execute (x) permission mean on a directory?', ['Run the directory as a program', 'Traverse it (access entries by name)', 'List its contents', 'Delete it'], 1, 'x on a directory allows traversal; r allows listing names.'),
  fs(11, 'tf', 'beginner', 'Deleting a file usually erases its data from the disk immediately.', null, 1, 'False. Typically the blocks are just marked free; data remains until overwritten.'),
  fs(12, 'numeric', 'intermediate', 'With indexed allocation, a 5-block file occupies how many disk blocks in total?', null, 6, 'Five data blocks plus one index block.'),
];

const k = mk('disk');
export const diskQ: Question[] = [
  k(1, 'numeric', 'beginner', 'Queue 98, 183, 37, 122, 14, 124, 65, 67; head at 53. Total head movement with FCFS?', null, 640, '45+85+146+85+108+110+59+2 = 640 cylinders.'),
  k(2, 'numeric', 'intermediate', 'Same queue, head at 53. Total head movement with SSTF?', null, 236, 'Order 65, 67, 37, 14, 98, 122, 124, 183: 12+2+30+23+84+24+2+59 = 236.'),
  k(3, 'numeric', 'intermediate', 'Same queue, head 53 moving toward 0, cylinders 0–199. SCAN total movement?', null, 236, '53 → 37 → 14 → 0 (53 cylinders), then 0 → 183 (183) = 236.'),
  k(4, 'numeric', 'advanced', 'Same queue, head 53 moving up, cylinders 0–199. C-LOOK total movement, counting the return jump?', null, 322, '53 → 183 (130), jump 183 → 14 (169), 14 → 37 (23) = 322.'),
  k(5, 'mcq', 'intermediate', 'Which algorithm can starve requests far from the head?', ['FCFS', 'SSTF', 'C-SCAN', 'SCAN'], 1, 'SSTF always picks the nearest request; a stream of nearby requests can postpone distant ones indefinitely.'),
  k(6, 'mcq', 'beginner', 'How does LOOK differ from SCAN?', ['LOOK never reverses', 'LOOK reverses at the last request instead of travelling to the disk end', 'LOOK is FCFS', 'LOOK only works on SSDs'], 1, 'LOOK avoids the needless travel to the end of the disk.'),
  k(7, 'tf', 'intermediate', 'Disk-arm scheduling algorithms give large gains on SSDs.', null, 1, 'False. SSDs have no mechanical seek; access time is nearly position-independent.'),
  k(8, 'mcq', 'intermediate', 'Why does C-SCAN provide more uniform waiting times than SCAN?', ['It serves requests in both directions', 'It treats the cylinders as circular and serves only in one direction', 'It uses priorities', 'It is greedy'], 1, 'Requests at both ends wait about the same, because service always sweeps in one direction.'),
  k(9, 'numeric', 'advanced', 'Same queue, head 53 moving up, cylinders 0–199. LOOK total movement?', null, 299, '53 → 183 (130), then 183 → 14 (169) = 299.'),
  k(10, 'mcq', 'beginner', 'Which component of disk access time usually dominates on an HDD?', ['Transfer time', 'Seek time', 'CPU time', 'Bus arbitration'], 1, 'Moving the arm mechanically (seek) typically takes the longest.'),
  k(11, 'numeric', 'intermediate', 'FCFS on queue 98, 183, 37, 122, 14, 124, 65, 67 with head 53 moves 640 cylinders. What is the average movement per request?', null, 80, '640 / 8 = 80.'),
  k(12, 'scenario', 'advanced', 'A database server on HDDs sees heavy random I/O and requires that no request waits too long. Which is the best choice?', ['SSTF', 'C-LOOK (or a deadline-based elevator)', 'Pure FCFS', 'Random order'], 1, 'C-LOOK keeps arm movement low while bounding waiting; deadline variants add explicit latency guarantees.'),
];

const io = mk('io');
export const ioQ: Question[] = [
  io(1, 'mcq', 'beginner', 'In programmed I/O, the CPU:', ['Is free during the transfer', 'Repeatedly polls the device status', 'Uses a DMA controller', 'Never accesses the device'], 1, 'Polling keeps the CPU busy checking status registers.'),
  io(2, 'mcq', 'intermediate', 'For transferring a large disk block, which method uses the least CPU time?', ['Programmed I/O', 'Interrupt-driven I/O (one interrupt per byte)', 'DMA', 'They are all equal'], 2, 'DMA moves the whole block and interrupts once at the end.'),
  io(3, 'tf', 'intermediate', 'With DMA, the CPU is completely uninvolved in the transfer.', null, 1, 'False. The CPU programs the DMA controller and handles its completion interrupt.'),
  io(4, 'mcq', 'beginner', 'What is spooling used for?', ['Encrypting files', 'Queueing jobs for a device that serves one job at a time, like a printer', 'Paging', 'CPU scheduling'], 1, 'Jobs are written to a disk queue, and a daemon feeds them to the device.'),
  io(5, 'mcq', 'intermediate', 'Which piece of software translates generic OS I/O requests into device-specific commands?', ['Compiler', 'Device driver', 'Shell', 'Bootloader'], 1, 'Drivers know the device controller’s registers and protocol.'),
  io(6, 'mcq', 'advanced', 'What is the key difference between a buffer and a cache?', ['There is none', 'A buffer may hold the only copy of data; a cache holds a copy of data stored elsewhere', 'Caches are on disk', 'Buffers are faster'], 1, 'Caches duplicate data for speed; buffers temporarily hold data in transit.'),
  io(7, 'mcq', 'intermediate', 'Double buffering helps because:', ['It halves memory usage', 'The producer fills one buffer while the consumer empties the other', 'It removes interrupts', 'It compresses data'], 1, 'Overlapping filling and draining smooths speed mismatches.'),
  io(8, 'scenario', 'advanced', 'A 10 Gbit NIC triggers an interrupt per packet and the CPU spends most time in handlers. What helps?', ['More interrupts', 'Interrupt coalescing or switching to polling under load', 'Disabling DMA', 'Smaller packets'], 1, 'Batching completions (or polling, as Linux NAPI does) reduces per-packet overhead.'),
  io(9, 'tf', 'beginner', 'Keyboards are usually handled with interrupts.', null, 0, 'True. Key presses are infrequent and unpredictable; interrupts avoid wasteful polling.'),
  io(10, 'mcq', 'intermediate', 'Which deadlock condition does spooling remove for printers?', ['Hold and wait', 'Mutual exclusion (from the processes’ point of view)', 'No preemption', 'Circular wait'], 1, 'Processes write to the spool concurrently; only the daemon uses the printer.'),
  io(11, 'numeric', 'intermediate', 'A DMA controller transfers 4096 bytes in 512-byte blocks, interrupting once per block. How many interrupts occur?', null, 8, '4096 / 512 = 8.'),
];

const sc = mk('security');
export const securityQ: Question[] = [
  sc(1, 'mcq', 'beginner', 'Authentication answers which question?', ['What may you do?', 'Who are you?', 'How fast is the CPU?', 'Where is the file?'], 1, 'Authentication verifies identity; authorization decides permissions.'),
  sc(2, 'predict', 'intermediate', 'File mode 640, owner alice, group staff. bob is in staff. Can bob write?', ['Yes', 'No'], 1, 'Group bits are r-- (4), so bob may read but not write.'),
  sc(3, 'predict', 'advanced', 'File mode 070, owner alice (in group staff). Can alice read it?', ['Yes — she is in the group', 'No — only the owner bits (---) are checked for the owner'], 1, 'UNIX checks exactly one class. Since alice is the owner, only the owner bits apply.'),
  sc(4, 'mcq', 'intermediate', 'An access control list corresponds to which part of the access matrix?', ['A row (domain)', 'A column (object)', 'The diagonal', 'The whole matrix'], 1, 'ACLs are stored per object, listing which domains have which rights.'),
  sc(5, 'mcq', 'intermediate', 'A capability list corresponds to:', ['A row (domain)', 'A column (object)', 'A single cell', 'A password'], 0, 'Capabilities are stored per domain, listing objects and rights.'),
  sc(6, 'tf', 'beginner', 'The principle of least privilege says programs should run with the minimum rights needed.', null, 0, 'True. This limits damage from bugs or attacks.'),
  sc(7, 'mcq', 'intermediate', 'Which hardware feature prevents user programs from executing privileged instructions?', ['TLB', 'Dual-mode (user/kernel) operation', 'DMA', 'Cache'], 1, 'The mode bit makes privileged instructions trap when executed in user mode.'),
  sc(8, 'numeric', 'beginner', 'What octal mode means owner rw-, group r--, others r--?', null, 644, 'rw- = 6, r-- = 4, r-- = 4.'),
  sc(9, 'scenario', 'intermediate', 'A web server must bind port 80 (requires root) but then handle untrusted requests. What should it do?', ['Run as root forever', 'Bind the port, then drop privileges to an unprivileged user', 'Disable permissions', 'Run in kernel mode'], 1, 'Dropping privileges applies least privilege after the privileged step.'),
  sc(10, 'mcq', 'advanced', 'How should an OS store user passwords?', ['Plain text', 'Reversible encryption', 'Salted, slow one-way hashes', 'In the inode'], 2, 'Salted slow hashes (bcrypt, scrypt, Argon2) resist offline cracking.'),
  sc(11, 'tf', 'intermediate', 'Root can read a file with mode 000 on a typical UNIX system.', null, 0, 'True. Root bypasses read/write permission checks (but still needs an x bit set to execute).'),
];

const vz = mk('virtualization');
export const virtualizationQ: Question[] = [
  vz(1, 'mcq', 'beginner', 'Which hypervisor type runs directly on hardware?', ['Type 1', 'Type 2', 'Both', 'Neither'], 0, 'Type 1 (bare-metal) hypervisors like ESXi, Hyper-V or Xen run without a host OS.'),
  vz(2, 'mcq', 'beginner', 'VirtualBox on Windows is an example of a:', ['Type 1 hypervisor', 'Type 2 hypervisor', 'Container runtime', 'Microkernel'], 1, 'It runs as an application on a host OS.'),
  vz(3, 'tf', 'intermediate', 'Containers include a full guest operating system kernel.', null, 1, 'False. Containers share the host kernel and isolate processes with namespaces and cgroups.'),
  vz(4, 'mcq', 'intermediate', 'Which Linux features underpin containers?', ['Paging and segmentation', 'Namespaces and cgroups', 'DMA and interrupts', 'TLB and MMU'], 1, 'Namespaces isolate views of system resources; cgroups limit and account resource usage.'),
  vz(5, 'mcq', 'advanced', 'What problem do Extended/Nested Page Tables (EPT/NPT) solve?', ['Disk scheduling', 'Two-level translation from guest virtual → guest physical → host physical in hardware', 'Process synchronisation', 'Boot time'], 1, 'Without them, hypervisors maintain shadow page tables in software.'),
  vz(6, 'numeric', 'intermediate', 'A host has 8 cores. Running VMs have 4, 4, 2 and 6 vCPUs. What is the vCPU-to-core overcommit ratio?', null, 2, 'Total vCPUs = 16; 16 / 8 = 2 (2:1).'),
  vz(7, 'mcq', 'intermediate', 'Which offers stronger isolation by default?', ['Containers', 'Virtual machines', 'They are identical', 'Neither isolates'], 1, 'VMs have separate kernels; a kernel exploit in a container can affect the whole host.'),
  vz(8, 'scenario', 'advanced', 'You need to run Windows and Linux applications side by side on one server with strong isolation. What fits best?', ['Linux containers only', 'Virtual machines on a hypervisor', 'chroot', 'One process per app'], 1, 'Containers share a kernel and cannot run a different OS kernel; VMs can.'),
  vz(9, 'tf', 'beginner', 'A guest OS usually believes it controls real hardware.', null, 0, 'True — unless it is paravirtualised and knowingly uses hypercalls.'),
  vz(10, 'mcq', 'advanced', 'What happens when a guest executes a sensitive instruction under trap-and-emulate virtualization?', ['It runs directly on hardware', 'It traps to the hypervisor, which emulates its effect', 'The host crashes', 'It is ignored'], 1, 'The hypervisor intercepts and emulates the instruction to keep control.'),
  vz(11, 'numeric', 'intermediate', 'A 32 GB host with a Type 1 hypervisor reserving 2 GB runs VMs of 8 GB and 12 GB. How many GB remain free (no overcommit)?', null, 10, '32 − 2 − 8 − 12 = 10 GB.'),
];
