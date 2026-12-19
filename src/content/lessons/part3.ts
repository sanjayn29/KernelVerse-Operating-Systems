import type { Lesson } from '../types';

export const fileSystems: Lesson = {
  module: 'file-systems',
  intro: {
    beginner: 'A file system organises data on storage into files and folders so you can find, protect and share it.',
    intermediate: 'Files have attributes (name, size, owner, permissions, timestamps) and support operations like create, open, read, write, seek and delete. Directories map names to files. The file system allocates disk blocks to files using contiguous, linked or indexed allocation and tracks free space.',
    advanced: 'UNIX file systems store metadata in inodes; directory entries map names to inode numbers, enabling hard links. Free space is tracked with bitmaps or free lists. Journaling (ext4, NTFS) keeps metadata consistent after crashes.',
  },
  topics: [
    { id: 'concept', title: 'File Concepts', beginner: 'A file is a named collection of related data.', intermediate: 'To the OS, a file is a sequence of bytes with metadata.', advanced: 'Everything-is-a-file: UNIX exposes devices, pipes and sockets through the same interface.' },
    { id: 'attributes', title: 'File Attributes', beginner: 'Name, type, size, location, owner, permissions, dates.', intermediate: 'Stored in the directory entry or an inode.', advanced: 'Extended attributes and ACLs add richer metadata.' },
    { id: 'operations', title: 'File Operations', beginner: 'Create, open, read, write, close, delete, rename.', intermediate: 'open() returns a file descriptor indexing the per-process open-file table.', advanced: 'The system-wide open-file table keeps the current offset and reference count.' },
    { id: 'directories', title: 'Directory Structures', beginner: 'Folders that contain files and other folders.', intermediate: 'Single-level, two-level, tree, acyclic graph (links) and general graph.', advanced: 'Hard links create multiple names for one inode; cycles complicate traversal and deletion.' },
    { id: 'allocation', title: 'File Allocation', beginner: 'How a file’s data is placed on disk blocks.', intermediate: 'Contiguous (fast, fragments), linked (no fragmentation, slow random access), indexed (index block).', advanced: 'ext4 uses extents (contiguous runs); FAT is linked allocation with the links stored in a table.' },
    { id: 'free-space', title: 'Free Space Management', beginner: 'Keeping track of which blocks are empty.', intermediate: 'Bit vector (bitmap), linked free list, grouping, counting.', advanced: 'Bitmaps make finding contiguous runs easy and are compact: 1 bit per block.' },
    { id: 'inode', title: 'Inodes', beginner: 'A record holding a file’s metadata and block addresses.', intermediate: 'Contains direct pointers, plus single, double and triple indirect pointers.', advanced: 'The file name is NOT in the inode; it is in the directory entry.' },
    { id: 'permissions', title: 'File Permissions', beginner: 'Rules for who can read, write or execute a file.', intermediate: 'UNIX: owner/group/others × rwx, e.g. 644 = rw-r--r--.', advanced: 'Directory x permission means “traverse”; r means “list names”.' },
  ],
  definitions: [
    { term: 'Block', def: 'Fixed-size unit of storage allocation.' },
    { term: 'Inode', def: 'Index node holding file metadata and data-block pointers.' },
    { term: 'File descriptor', def: 'Small integer handle returned by open().' },
  ],
  analogy: {
    title: 'Folders in a filing cabinet',
    story: 'Documents (files) are kept in folders (directories) inside a cabinet (the disk). A catalogue card (inode) says how long the document is and which drawers its pages are in.',
    mapping: [['Document', 'File'], ['Folder', 'Directory'], ['Catalogue card', 'Inode'], ['Drawer slot', 'Disk block']],
    limits: 'A real file’s pages may be scattered across the disk; the file system hides this completely.',
  },
  examples: ['FAT32 on USB drives uses linked allocation via a table.', 'ext4 on Linux uses inodes and extents.', 'chmod 755 script.sh makes a script executable for everyone.'],
  pros: ['Persistent, named, organised storage', 'Protection and sharing'],
  cons: ['Metadata overhead', 'Fragmentation and consistency challenges'],
  misconceptions: [
    { myth: 'Deleting a file erases its data immediately.', truth: 'Usually only the metadata is removed and blocks are marked free.' },
    { myth: 'The file name is stored inside the file.', truth: 'Names live in directory entries.' },
    { myth: 'Moving a file always copies its data.', truth: 'Within one file system a move just changes directory entries.' },
  ],
};

export const disk: Lesson = {
  module: 'disk',
  intro: {
    beginner: 'A hard disk has a moving arm (head) that must travel to the right track (cylinder) before reading. Disk scheduling decides the order of requests to reduce arm movement.',
    intermediate: 'Access time = seek time + rotational latency + transfer time; seek time dominates and grows with distance, so we minimise total head movement. Algorithms: FCFS, SSTF, SCAN, C-SCAN, LOOK and C-LOOK.',
    advanced: 'SSTF is greedy and can starve far requests; SCAN/C-SCAN bound waiting time; C-SCAN/C-LOOK give more uniform wait. On SSDs there is no mechanical seek, so these algorithms matter little — SSD controllers handle wear levelling and parallelism instead, and Linux often uses simple (none/mq-deadline) schedulers.',
  },
  topics: [
    { id: 'fcfs', title: 'FCFS', beginner: 'Serve requests in arrival order.', intermediate: 'Fair, but the head may swing back and forth wildly.', advanced: 'No starvation; poor throughput under load.' },
    { id: 'sstf', title: 'SSTF', beginner: 'Always go to the nearest request.', intermediate: 'Much less movement than FCFS but can starve distant requests.', advanced: 'Not optimal: a greedy choice can lead to more total movement than SCAN.' },
    { id: 'scan', title: 'SCAN (Elevator)', beginner: 'Move in one direction serving requests, then reverse.', intermediate: 'Goes to the end of the disk before reversing.', advanced: 'Requests just behind the head wait almost two full sweeps.' },
    { id: 'cscan', title: 'C-SCAN', beginner: 'Move one way serving requests, then jump back to the start.', intermediate: 'Treats cylinders as a circle for more uniform waiting times.', advanced: 'Whether the return seek is counted in head movement varies by textbook; this lab lets you toggle it.' },
    { id: 'look', title: 'LOOK', beginner: 'Like SCAN, but reverse at the last request instead of the disk end.', intermediate: 'Saves unnecessary travel.', advanced: 'Most practical elevator implementations are LOOK variants.' },
    { id: 'clook', title: 'C-LOOK', beginner: 'Like C-SCAN, but jump back only to the lowest pending request.', intermediate: 'Combines LOOK’s savings with C-SCAN’s uniformity.', advanced: 'Return jump still costs time even though no request is served.' },
    { id: 'ssd', title: 'HDD vs SSD', beginner: 'SSDs have no moving parts, so there is no seek time.', intermediate: 'SSD access time is nearly uniform; ordering by cylinder gives little benefit.', advanced: 'SSDs care about write amplification, garbage collection and parallel channels; I/O schedulers focus on fairness and latency.' },
  ],
  definitions: [
    { term: 'Seek time', def: 'Time to move the head to the target cylinder.' },
    { term: 'Rotational latency', def: 'Time waiting for the sector to rotate under the head.' },
    { term: 'Total head movement', def: 'Sum of absolute cylinder distances travelled.' },
  ],
  analogy: {
    title: 'Elevator in a building',
    story: 'An elevator serving floors keeps moving in one direction, picking people up, then reverses — exactly SCAN/LOOK. A greedy elevator that always goes to the nearest call (SSTF) may ignore someone on the top floor for a long time.',
    mapping: [['Floor', 'Cylinder'], ['Elevator car', 'Disk head'], ['Call buttons', 'Pending requests']],
    limits: 'Elevators carry people both ways at once; a disk head services one request at a time.',
  },
  examples: ['Database servers with HDDs benefit from request merging and elevator scheduling.', 'Linux mq-deadline scheduler groups requests and enforces deadlines.'],
  pros: ['Higher throughput on HDDs', 'Lower average response time'],
  cons: ['Starvation risk (SSTF)', 'Little value on SSDs'],
  misconceptions: [
    { myth: 'SSTF is optimal.', truth: 'It is greedy; it minimises each step, not the total, and can starve requests.' },
    { myth: 'SCAN and LOOK are identical.', truth: 'SCAN goes to the disk end; LOOK reverses at the last request.' },
    { myth: 'Disk scheduling matters equally on SSDs.', truth: 'SSDs have no seek; ordering by cylinder is largely irrelevant.' },
  ],
  formulas: [
    { name: 'Total head movement', tex: 'H = \\sum_{i=1}^{n} |c_i - c_{i-1}|', explain: 'c₀ is the initial head position.' },
    { name: 'Average movement', tex: '\\bar{H} = H / n', explain: 'n = number of requests.' },
    { name: 'Access time', tex: 'T = T_{seek} + T_{rotation} + T_{transfer}', explain: 'Seek usually dominates on HDDs.' },
  ],
};

export const io: Lesson = {
  module: 'io',
  intro: {
    beginner: 'I/O management is how the OS talks to devices like keyboards, disks and printers. Devices are slow compared to the CPU, so the OS tries to keep the CPU busy while waiting.',
    intermediate: 'Each device has a controller with registers; a device driver translates OS requests into controller commands. Data moves by programmed I/O (polling), interrupt-driven I/O, or Direct Memory Access (DMA). Buffering, caching and spooling smooth out speed differences.',
    advanced: 'The kernel I/O subsystem provides a uniform interface (block, character, network devices), schedules requests, manages buffers and handles errors. DMA uses cycle stealing on the memory bus; IOMMUs translate device addresses for protection.',
  },
  topics: [
    { id: 'devices', title: 'Input/Output Devices', beginner: 'Hardware that brings data in or sends it out.', intermediate: 'Block devices (disks), character devices (keyboards), network devices.', advanced: 'Device speeds span many orders of magnitude, from bytes/s to tens of GB/s.' },
    { id: 'controllers', title: 'Device Controllers', beginner: 'Electronics that operate a device.', intermediate: 'Expose status, control and data registers to the CPU.', advanced: 'Accessed via port-mapped or memory-mapped I/O.' },
    { id: 'drivers', title: 'Device Drivers', beginner: 'Software that knows how to talk to a specific device.', intermediate: 'Runs in the kernel; presents a standard interface to the OS.', advanced: 'Drivers cause a large share of kernel crashes, motivating user-space drivers and microkernels.' },
    { id: 'pio', title: 'Programmed I/O', beginner: 'The CPU keeps checking the device until it is ready.', intermediate: 'Polling wastes CPU cycles but has low latency for very fast devices.', advanced: 'High-speed NICs sometimes switch to polling under heavy load (NAPI) to avoid interrupt storms.' },
    { id: 'interrupt-io', title: 'Interrupt-Driven I/O', beginner: 'The device tells the CPU when it is ready.', intermediate: 'The CPU does other work meanwhile; each completion costs interrupt overhead.', advanced: 'Interrupt coalescing groups completions to reduce overhead.' },
    { id: 'dma', title: 'Direct Memory Access', beginner: 'A helper chip copies data between device and memory without the CPU.', intermediate: 'The CPU sets up the transfer; the DMA controller interrupts when done.', advanced: 'Cycle stealing can slightly slow the CPU’s memory access during transfers.' },
    { id: 'buffering', title: 'Buffering', beginner: 'Temporary storage to cope with speed differences.', intermediate: 'Single, double and circular buffering.', advanced: 'Double buffering lets the producer fill one buffer while the consumer drains the other.' },
    { id: 'caching', title: 'Caching', beginner: 'Keeping copies of frequently used data in faster storage.', intermediate: 'The page cache keeps disk blocks in RAM.', advanced: 'A buffer may hold the only copy of data; a cache always holds a copy.' },
    { id: 'spooling', title: 'Spooling', beginner: 'Queueing jobs for a device that can serve only one at a time.', intermediate: 'Print jobs are written to disk and a daemon feeds the printer.', advanced: 'Spooling removes the mutual-exclusion deadlock condition for printers.' },
  ],
  definitions: [
    { term: 'Polling', def: 'Repeatedly reading a device status register.' },
    { term: 'DMA', def: 'Direct Memory Access: device ↔ memory transfer without CPU copying.' },
    { term: 'Spool', def: 'Simultaneous Peripheral Operations On-Line — a queue on disk.' },
  ],
  analogy: {
    title: 'Waiting for a delivery',
    story: 'Polling is opening the door every minute to check for the courier. Interrupts are a doorbell. DMA is hiring an assistant to receive and unpack the parcels, then tell you when everything is done.',
    mapping: [['Checking the door', 'Polling (PIO)'], ['Doorbell', 'Interrupt'], ['Assistant', 'DMA controller']],
    limits: 'The assistant still uses the hallway (memory bus), occasionally getting in your way.',
  },
  examples: ['Keyboards use interrupts.', 'Disks and NICs use DMA.', 'Print queues in Windows and CUPS spool jobs.'],
  pros: ['CPU stays productive during slow I/O', 'Uniform device interface'],
  cons: ['Interrupt overhead', 'Driver complexity and bugs'],
  misconceptions: [
    { myth: 'DMA means the CPU is not involved at all.', truth: 'The CPU programs the transfer and handles the completion interrupt.' },
    { myth: 'Polling is always bad.', truth: 'For very fast devices polling can beat interrupts.' },
    { myth: 'Buffering and caching are the same.', truth: 'A cache holds a copy; a buffer may hold the only copy.' },
  ],
};

export const security: Lesson = {
  module: 'security',
  intro: {
    beginner: 'Protection decides who can do what inside the computer. Security protects the system against attackers. The OS checks your identity and then checks your permissions for every action.',
    intermediate: 'Authentication verifies identity (passwords, keys, biometrics); authorization decides allowed operations. Protection domains define the rights a process has; the access control matrix models domains × objects, implemented as ACLs (columns) or capability lists (rows). Hardware privilege levels isolate the kernel.',
    advanced: 'The principle of least privilege limits damage from bugs and compromise. UNIX checks exactly one permission class (owner, group or other) in order; root bypasses most checks. Mechanisms like setuid, capabilities, SELinux and sandboxing refine these models.',
  },
  topics: [
    { id: 'authn', title: 'Authentication', beginner: 'Proving who you are.', intermediate: 'Something you know, have, or are; multi-factor combines them.', advanced: 'Passwords are stored as salted slow hashes (bcrypt, Argon2), never in plain text.' },
    { id: 'authz', title: 'Authorization', beginner: 'Deciding what you are allowed to do.', intermediate: 'Checked by the kernel on each operation, e.g. open() checks permissions.', advanced: 'Policy vs mechanism: the OS provides mechanisms; administrators set policy.' },
    { id: 'access', title: 'Access Control', beginner: 'Rules that allow or deny access.', intermediate: 'Discretionary (owner decides), mandatory (system policy), role-based.', advanced: 'SELinux implements mandatory access control with type enforcement.' },
    { id: 'domains', title: 'Protection Domains', beginner: 'The set of rights a process currently has.', intermediate: 'A domain is a set of (object, rights) pairs; processes may switch domains.', advanced: 'UNIX domains are associated with user IDs; setuid programs switch domain.' },
    { id: 'matrix', title: 'Access Control Matrix', beginner: 'A table: rows are users/domains, columns are objects.', intermediate: 'Each cell lists the allowed rights.', advanced: 'Stored by column (ACL) or by row (capability list) because the full matrix is sparse.' },
    { id: 'perms', title: 'File Permissions', beginner: 'Read, write, execute for owner, group, others.', intermediate: 'Octal 754 = rwx r-x r--.', advanced: 'Only one class is checked: an owner with fewer rights than “others” is still restricted to the owner bits.' },
    { id: 'privilege', title: 'Privilege Levels', beginner: 'Hardware modes that restrict powerful instructions.', intermediate: 'Kernel mode (ring 0) vs user mode (ring 3).', advanced: 'Hypervisors use an even more privileged mode (VMX root / EL2).' },
    { id: 'isolation', title: 'User and Kernel Isolation', beginner: 'Apps cannot touch kernel memory directly.', intermediate: 'Page-table entries mark kernel pages as supervisor-only.', advanced: 'Meltdown led to kernel page-table isolation (KPTI) to separate address spaces.' },
    { id: 'least', title: 'Principle of Least Privilege', beginner: 'Give each program only the rights it needs.', intermediate: 'Limits damage if the program is compromised.', advanced: 'Implemented via dropping privileges, sandboxes, and fine-grained capabilities.' },
  ],
  definitions: [
    { term: 'ACL', def: 'Access control list: for one object, the list of (domain, rights).' },
    { term: 'Capability', def: 'An unforgeable token granting rights to an object.' },
    { term: 'setuid', def: 'Program runs with its owner’s privileges.' },
  ],
  analogy: {
    title: 'Office building key cards',
    story: 'Reception checks your ID (authentication). Your key card opens only certain doors (authorization). Security guards have master keys (root). Least privilege means interns don’t get the server-room card.',
    mapping: [['ID check', 'Authentication'], ['Key card', 'Capability / permissions'], ['Door list per card', 'Capability list'], ['List on each door', 'ACL'], ['Master key', 'Root / kernel mode']],
    limits: 'Key cards are checked once at the door; an OS checks permissions on operations (e.g. at open()).',
  },
  examples: ['Permission denied when editing /etc/hosts without sudo.', 'Android apps request specific permissions.', 'A web server dropping root after binding port 80.'],
  pros: ['Confidentiality, integrity and availability', 'Contain damage from bugs'],
  cons: ['Complex policies are error-prone', 'Overly strict rules hinder users'],
  misconceptions: [
    { myth: 'If others can read a file, the owner surely can.', truth: 'UNIX checks only the owner bits for the owner.' },
    { myth: 'Authentication and authorization are the same.', truth: 'One proves identity; the other decides rights.' },
    { myth: 'Running everything as admin is fine on a personal machine.', truth: 'Malware then inherits full privileges.' },
  ],
};

export const virtualization: Lesson = {
  module: 'virtualization',
  intro: {
    beginner: 'Virtualization lets one physical computer run several isolated “virtual computers”, each with its own operating system.',
    intermediate: 'A hypervisor (Virtual Machine Monitor) multiplexes CPU, memory and devices among virtual machines. Type 1 hypervisors run on bare metal; Type 2 run on top of a host OS. Containers instead share the host kernel and isolate processes with namespaces and cgroups.',
    advanced: 'CPU virtualization uses trap-and-emulate, binary translation or hardware extensions (Intel VT-x, AMD-V). Memory virtualization needs two-level translation (guest virtual → guest physical → host physical), accelerated by nested/extended page tables. Overcommitment of vCPUs is common; RAM overcommit uses ballooning and page sharing.',
  },
  topics: [
    { id: 'vm', title: 'Virtual Machines', beginner: 'A software computer running inside a real computer.', intermediate: 'Each VM has virtual CPUs, RAM, disks and network cards.', advanced: 'VMs can be snapshotted, cloned and live-migrated between hosts.' },
    { id: 'hypervisor', title: 'Hypervisors', beginner: 'The software that creates and runs VMs.', intermediate: 'Provides isolation, resource management and device emulation.', advanced: 'Must satisfy Popek–Goldberg requirements: equivalence, resource control, efficiency.' },
    { id: 'type1', title: 'Type 1 Hypervisors', beginner: 'Run directly on the hardware.', intermediate: 'Examples: VMware ESXi, Microsoft Hyper-V, Xen, KVM (integrated into Linux).', advanced: 'Used in data centres for performance and isolation.' },
    { id: 'type2', title: 'Type 2 Hypervisors', beginner: 'Run as an app on a normal OS.', intermediate: 'Examples: VirtualBox, VMware Workstation.', advanced: 'Extra host-OS layer adds overhead but is convenient for desktops.' },
    { id: 'host', title: 'Host Operating System', beginner: 'The OS running on the real hardware.', intermediate: 'In Type 2 setups it owns the devices and runs the hypervisor.', advanced: 'Its memory and CPU usage reduce what is available to guests.' },
    { id: 'guest', title: 'Guest Operating System', beginner: 'The OS inside a VM.', intermediate: 'Believes it owns the hardware.', advanced: 'Paravirtualised guests know they are virtualised and use hypercalls for efficiency.' },
    { id: 'cpu-virt', title: 'CPU Virtualization', beginner: 'Sharing physical cores among virtual CPUs.', intermediate: 'vCPUs are scheduled like threads on physical cores.', advanced: 'Sensitive instructions trap to the hypervisor; VT-x adds a root mode to make this efficient.' },
    { id: 'mem-virt', title: 'Memory Virtualization', beginner: 'Giving each VM its own private memory.', intermediate: 'Guest physical memory is mapped onto host physical memory.', advanced: 'Shadow page tables or EPT/NPT handle the two-level translation.' },
    { id: 'hw-virt', title: 'Hardware Virtualization', beginner: 'CPU features that make virtualization fast.', intermediate: 'Intel VT-x/VT-d, AMD-V/AMD-Vi.', advanced: 'IOMMUs allow safe direct device assignment (passthrough) to VMs.' },
    { id: 'containers', title: 'Containers', beginner: 'Lightweight isolated environments sharing the host OS kernel.', intermediate: 'Built with namespaces (isolation) and cgroups (resource limits).', advanced: 'Weaker isolation boundary than VMs because the kernel is shared.' },
    { id: 'cvm', title: 'Containers vs Virtual Machines', beginner: 'Containers are lighter; VMs are more isolated.', intermediate: 'VMs include a full guest OS; containers only package the app and its libraries.', advanced: 'Hybrid approaches (Kata Containers, Firecracker microVMs) combine container ergonomics with VM isolation.' },
  ],
  definitions: [
    { term: 'vCPU', def: 'A virtual CPU presented to a guest, scheduled on a physical core.' },
    { term: 'Overcommit', def: 'Allocating more virtual resources than physical ones.' },
    { term: 'Namespace', def: 'Linux mechanism isolating a process’s view of PIDs, mounts, network, etc.' },
  ],
  analogy: {
    title: 'Apartments in one building',
    story: 'One building (server) holds many apartments (VMs). Each apartment has its own kitchen and plumbing (a full guest OS). Containers are more like rooms in a shared house: private bedrooms but a common kitchen (the host kernel).',
    mapping: [['Building', 'Physical host'], ['Building management', 'Hypervisor'], ['Apartment', 'Virtual machine'], ['Shared-house room', 'Container'], ['Common kitchen', 'Shared host kernel']],
    limits: 'Apartment walls are physical; VM isolation depends on hypervisor correctness.',
  },
  examples: ['Cloud providers run customer VMs on shared servers.', 'Docker containers package microservices.', 'Developers run Linux VMs on Windows with Hyper-V or VirtualBox.'],
  pros: ['Server consolidation', 'Isolation and snapshots', 'Easy testing of different OSes'],
  cons: ['Overhead (especially Type 2)', 'Noisy neighbours when overcommitted', 'Larger attack surface in the hypervisor'],
  misconceptions: [
    { myth: 'Containers are tiny virtual machines.', truth: 'Containers share the host kernel; they do not virtualize hardware.' },
    { myth: 'A VM can use more vCPUs than physical cores at full speed.', truth: 'vCPUs beyond physical cores are time-sliced.' },
    { myth: 'Type 2 hypervisors are not real virtualization.', truth: 'They are; they just rely on a host OS for device access.' },
  ],
};
