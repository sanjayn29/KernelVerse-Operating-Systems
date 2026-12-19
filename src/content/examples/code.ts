/** Educational reference implementations shown in the Code stages (displayed, not executed). */

export const CODE = {
  scheduling: {
    c: `/* Round Robin scheduling (educational) */
#include <stdio.h>
#define N 4
typedef struct { int id, at, bt, rem, ct; } Proc;

int main(void) {
    Proc p[N] = {{1,0,5,5,0},{2,1,3,3,0},{3,2,8,8,0},{4,3,6,6,0}};
    int q = 2, t = 0, done = 0, queue[64], head = 0, tail = 0, inq[N] = {0};
    queue[tail++] = 0; inq[0] = 1;              /* P1 arrives at t=0 */
    while (done < N) {
        if (head == tail) { t++; continue; }    /* CPU idle */
        int i = queue[head++];
        int run = p[i].rem < q ? p[i].rem : q;
        t += run; p[i].rem -= run;
        for (int k = 0; k < N; k++)             /* admit arrivals first */
            if (!inq[k] && p[k].at <= t) { queue[tail++] = k; inq[k] = 1; }
        if (p[i].rem > 0) queue[tail++] = i;    /* back of the queue */
        else { p[i].ct = t; done++; }
    }
    for (int i = 0; i < N; i++) {
        int tat = p[i].ct - p[i].at, wt = tat - p[i].bt;
        printf("P%d CT=%d TAT=%d WT=%d\\n", p[i].id, p[i].ct, tat, wt);
    }
    return 0;
}`,
    python: `# FCFS, SJF and Round Robin (educational)
from collections import deque

def fcfs(procs):
    t, out = 0, {}
    for p in sorted(procs, key=lambda p: p["at"]):
        t = max(t, p["at"]) + p["bt"]
        out[p["id"]] = t
    return out

def sjf(procs):
    t, done, out = 0, set(), {}
    while len(done) < len(procs):
        ready = [p for p in procs if p["at"] <= t and p["id"] not in done]
        if not ready:
            t += 1; continue
        p = min(ready, key=lambda p: (p["bt"], p["at"]))
        t += p["bt"]; out[p["id"]] = t; done.add(p["id"])
    return out

def round_robin(procs, q):
    procs = sorted(procs, key=lambda p: p["at"])
    rem = {p["id"]: p["bt"] for p in procs}
    t, i, queue, out = 0, 0, deque(), {}
    while len(out) < len(procs):
        while i < len(procs) and procs[i]["at"] <= t:
            queue.append(procs[i]["id"]); i += 1
        if not queue:
            t = procs[i]["at"]; continue
        pid = queue.popleft()
        run = min(q, rem[pid]); t += run; rem[pid] -= run
        while i < len(procs) and procs[i]["at"] <= t:   # arrivals before re-queue
            queue.append(procs[i]["id"]); i += 1
        if rem[pid]: queue.append(pid)
        else: out[pid] = t
    return out  # completion times; TAT = CT - AT, WT = TAT - BT`,
  },
  banker: {
    c: `/* Banker's safety algorithm (educational) */
#include <stdbool.h>
#define N 5
#define M 3
bool is_safe(int avail[M], int max[N][M], int alloc[N][M], int seq[N]) {
    int work[M], need[N][M], count = 0; bool finish[N] = {false};
    for (int j = 0; j < M; j++) work[j] = avail[j];
    for (int i = 0; i < N; i++) for (int j = 0; j < M; j++) need[i][j] = max[i][j] - alloc[i][j];
    bool progress = true;
    while (progress) {
        progress = false;
        for (int i = 0; i < N; i++) {
            if (finish[i]) continue;
            int j; for (j = 0; j < M && need[i][j] <= work[j]; j++);
            if (j == M) {                         /* Need[i] <= Work */
                for (int k = 0; k < M; k++) work[k] += alloc[i][k];
                finish[i] = true; seq[count++] = i; progress = true;
            }
        }
    }
    return count == N;
}`,
    python: `def is_safe(available, max_need, allocation):
    n, m = len(allocation), len(available)
    need = [[max_need[i][j] - allocation[i][j] for j in range(m)] for i in range(n)]
    work, finish, seq = list(available), [False] * n, []
    progress = True
    while progress:
        progress = False
        for i in range(n):
            if not finish[i] and all(need[i][j] <= work[j] for j in range(m)):
                work = [work[j] + allocation[i][j] for j in range(m)]
                finish[i] = True; seq.append(i); progress = True
    return all(finish), seq

def request(pid, req, available, max_need, allocation):
    need = [max_need[pid][j] - allocation[pid][j] for j in range(len(req))]
    if any(r > n for r, n in zip(req, need)): raise ValueError("exceeds maximum claim")
    if any(r > a for r, a in zip(req, available)): return "wait"
    avail2 = [a - r for a, r in zip(available, req)]
    alloc2 = [row[:] for row in allocation]
    alloc2[pid] = [a + r for a, r in zip(alloc2[pid], req)]
    safe, _ = is_safe(avail2, max_need, alloc2)
    return "granted" if safe else "denied (unsafe)"`,
  },
  replacement: {
    c: `/* FIFO and LRU page replacement (educational) */
int fifo(int refs[], int n, int frames) {
    int f[16], next = 0, faults = 0;
    for (int i = 0; i < frames; i++) f[i] = -1;
    for (int i = 0; i < n; i++) {
        int hit = 0;
        for (int j = 0; j < frames; j++) if (f[j] == refs[i]) hit = 1;
        if (!hit) { f[next] = refs[i]; next = (next + 1) % frames; faults++; }
    }
    return faults;
}
int lru(int refs[], int n, int frames) {
    int f[16], last[16], faults = 0;
    for (int i = 0; i < frames; i++) { f[i] = -1; last[i] = -1; }
    for (int i = 0; i < n; i++) {
        int pos = -1;
        for (int j = 0; j < frames; j++) if (f[j] == refs[i]) pos = j;
        if (pos < 0) {                              /* fault: pick LRU (or empty) */
            pos = 0;
            for (int j = 1; j < frames; j++) if (last[j] < last[pos]) pos = j;
            f[pos] = refs[i]; faults++;
        }
        last[pos] = i;
    }
    return faults;
}`,
    python: `def fifo(refs, frames):
    mem, faults = [], 0
    for r in refs:
        if r not in mem:
            faults += 1
            if len(mem) == frames: mem.pop(0)   # evict oldest
            mem.append(r)
    return faults

def lru(refs, frames):
    mem, faults = [], 0
    for r in refs:
        if r in mem:
            mem.remove(r)                       # refresh recency
        else:
            faults += 1
            if len(mem) == frames: mem.pop(0)   # least recently used is first
        mem.append(r)
    return faults

def opt(refs, frames):
    mem, faults = [], 0
    for i, r in enumerate(refs):
        if r in mem: continue
        faults += 1
        if len(mem) < frames: mem.append(r); continue
        future = refs[i + 1:]
        victim = max(mem, key=lambda p: future.index(p) if p in future else float("inf"))
        mem[mem.index(victim)] = r
    return faults`,
  },
  disk: {
    c: `/* SSTF disk scheduling (educational) */
#include <stdlib.h>
int sstf(int req[], int n, int head) {
    int done[64] = {0}, total = 0;
    for (int k = 0; k < n; k++) {
        int best = -1;
        for (int i = 0; i < n; i++)
            if (!done[i] && (best < 0 || abs(req[i] - head) < abs(req[best] - head))) best = i;
        total += abs(req[best] - head);
        head = req[best]; done[best] = 1;
    }
    return total;
}`,
    python: `def sstf(requests, head):
    pending, total, order = list(requests), 0, []
    while pending:
        nxt = min(pending, key=lambda r: abs(r - head))
        total += abs(nxt - head); head = nxt
        order.append(nxt); pending.remove(nxt)
    return total, order

def scan(requests, head, max_cyl, direction="up"):
    up = sorted(r for r in requests if r >= head)
    down = sorted((r for r in requests if r < head), reverse=True)
    path = [head] + (up + ([max_cyl] if down else []) + down if direction == "up"
                     else down + ([0] if up else []) + up)
    return sum(abs(b - a) for a, b in zip(path, path[1:])), path

def look(requests, head, direction="up"):
    up = sorted(r for r in requests if r >= head)
    down = sorted((r for r in requests if r < head), reverse=True)
    path = [head] + (up + down if direction == "up" else down + up)
    return sum(abs(b - a) for a, b in zip(path, path[1:])), path`,
  },
  memory: {
    c: `/* First / best / worst fit over a hole list (educational) */
typedef struct { int start, size; } Hole;
int choose(Hole h[], int n, int req, char strategy) {
    int pick = -1;
    for (int i = 0; i < n; i++) {
        if (h[i].size < req) continue;
        if (strategy == 'f') return i;                        /* first fit */
        if (pick < 0 ||
            (strategy == 'b' && h[i].size < h[pick].size) ||   /* best fit  */
            (strategy == 'w' && h[i].size > h[pick].size))     /* worst fit */
            pick = i;
    }
    return pick;  /* -1 → no hole large enough */
}`,
    python: `def allocate(holes, size, strategy="first"):
    fits = [h for h in holes if h["size"] >= size]
    if not fits:
        total = sum(h["size"] for h in holes)
        return None, "external fragmentation" if total >= size else "insufficient memory"
    if strategy == "first": h = fits[0]
    elif strategy == "best": h = min(fits, key=lambda h: h["size"])
    else: h = max(fits, key=lambda h: h["size"])           # worst fit
    addr = h["start"]; h["start"] += size; h["size"] -= size
    return addr, "ok"

def translate(logical, page_size, page_table):
    page, offset = divmod(logical, page_size)
    frame = page_table.get(page)
    if frame is None: raise LookupError("page fault")
    return frame * page_size + offset`,
  },
  sync: {
    c: `/* Bounded buffer with POSIX semaphores (educational) */
#include <semaphore.h>
#include <pthread.h>
#define N 5
int buffer[N], in = 0, out = 0;
sem_t empty, full; pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;
/* sem_init(&empty, 0, N); sem_init(&full, 0, 0); */
void *producer(void *arg) {
    for (int item = 0;; item++) {
        sem_wait(&empty);              /* wait for a free slot   */
        pthread_mutex_lock(&mutex);    /* enter critical section */
        buffer[in] = item; in = (in + 1) % N;
        pthread_mutex_unlock(&mutex);
        sem_post(&full);               /* one more filled slot   */
    }
}
void *consumer(void *arg) {
    for (;;) {
        sem_wait(&full);
        pthread_mutex_lock(&mutex);
        int item = buffer[out]; out = (out + 1) % N;
        pthread_mutex_unlock(&mutex);
        sem_post(&empty);
        (void)item;
    }
}`,
    python: `import threading

counter = 0
lock = threading.Lock()

def unsafe_increment(n):
    global counter
    for _ in range(n):
        tmp = counter      # read
        tmp += 1           # modify
        counter = tmp      # write  -> updates can be lost

def safe_increment(n):
    global counter
    for _ in range(n):
        with lock:         # acquire ... release
            counter += 1

# Peterson's algorithm for process i (j = 1 - i)
flag, turn = [False, False], 0
def peterson_enter(i):
    global turn
    j = 1 - i
    flag[i] = True
    turn = j
    while flag[j] and turn == j:
        pass               # busy wait
def peterson_exit(i):
    flag[i] = False`,
  },
  process: {
    c: `/* fork / exec / wait (educational, POSIX) */
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>
int main(void) {
    pid_t pid = fork();                 /* duplicate the process          */
    if (pid < 0) { perror("fork"); return 1; }
    if (pid == 0) {                     /* child: fork returned 0         */
        execlp("ls", "ls", "-l", NULL); /* replace image with ls          */
        perror("exec"); return 1;
    }
    int status;
    waitpid(pid, &status, 0);           /* reap child → no zombie         */
    printf("child %d exited with %d\\n", pid, WEXITSTATUS(status));
    return 0;
}`,
    python: `import os

pid = os.fork()                 # POSIX only
if pid == 0:
    os.execvp("ls", ["ls", "-l"])   # child becomes 'ls'
else:
    _, status = os.waitpid(pid, 0)  # parent reaps the child
    print("child", pid, "exit", os.waitstatus_to_exitcode(status))

# Five-state model transitions
TRANSITIONS = {
    ("new", "admit"): "ready", ("ready", "dispatch"): "running",
    ("running", "preempt"): "ready", ("running", "io_request"): "waiting",
    ("waiting", "io_complete"): "ready", ("running", "exit"): "terminated",
}`,
  },
  threads: {
    c: `/* Creating threads with pthreads (educational) */
#include <pthread.h>
#include <stdio.h>
#define T 4
long partial[T];
void *work(void *arg) {
    long id = (long)arg, s = 0;
    for (long i = id; i < 100000000; i += T) s += i;   /* each thread: 1/T of the work */
    partial[id] = s;
    return NULL;
}
int main(void) {
    pthread_t th[T];
    for (long i = 0; i < T; i++) pthread_create(&th[i], NULL, work, (void *)i);
    long total = 0;
    for (int i = 0; i < T; i++) { pthread_join(th[i], NULL); total += partial[i]; }
    printf("%ld\\n", total);
}`,
    python: `from concurrent.futures import ProcessPoolExecutor

def amdahl(serial_fraction, cores):
    return 1 / (serial_fraction + (1 - serial_fraction) / cores)

def chunk_sum(args):
    start, step, n = args
    return sum(range(start, n, step))

if __name__ == "__main__":
    T, N = 4, 10_000_000
    # processes sidestep CPython's GIL for CPU-bound parallelism
    with ProcessPoolExecutor(T) as ex:
        print(sum(ex.map(chunk_sum, [(i, T, N) for i in range(T)])))
    print([round(amdahl(0.1, n), 2) for n in (1, 2, 4, 8, 16)])`,
  },
  files: {
    c: `/* Indexed allocation lookup and permission check (educational) */
#include <stdint.h>
#define DIRECT 12
typedef struct { uint32_t size, mode, uid, gid; uint32_t direct[DIRECT]; uint32_t indirect; } inode;
/* map a logical block number to a disk block */
uint32_t bmap(inode *ip, uint32_t lbn, uint32_t (*read_ptr)(uint32_t blk, uint32_t idx)) {
    if (lbn < DIRECT) return ip->direct[lbn];
    return read_ptr(ip->indirect, lbn - DIRECT);   /* one extra disk read */
}
int can_access(inode *ip, uint32_t uid, int in_group, int want /* 4=r 2=w 1=x */) {
    if (uid == 0) return 1;                         /* root (r/w)          */
    int bits = uid == ip->uid ? (ip->mode >> 6) : in_group ? (ip->mode >> 3) : ip->mode;
    return (bits & want) == want;                   /* only ONE class used */
}`,
    python: `def access_path(method, file, k):
    """Blocks read to reach logical block k."""
    if method == "contiguous": return [file["start"] + k]
    if method == "linked":     return file["blocks"][:k + 1]   # follow pointers
    return [file["index"], file["blocks"][k]]                    # indexed

def check(user, groups, f, op):
    bit = {"r": 4, "w": 2, "x": 1}[op]
    if user == "root": return op != "x" or bool(f["mode"] & 0o111)
    if user == f["owner"]:   cls = (f["mode"] >> 6) & 7
    elif f["group"] in groups: cls = (f["mode"] >> 3) & 7
    else:                      cls = f["mode"] & 7
    return bool(cls & bit)`,
  },
  io: {
    c: `/* Programmed I/O vs DMA (educational pseudo-driver) */
void pio_read(volatile uint8_t *status, volatile uint8_t *data, uint8_t *buf, int n) {
    for (int i = 0; i < n; i++) {
        while (!(*status & READY)) ;   /* busy-wait: CPU does nothing else */
        buf[i] = *data;                /* CPU copies every byte            */
    }
}
void dma_read(struct dma_regs *dma, uintptr_t phys_buf, int n) {
    dma->addr = phys_buf;              /* destination in RAM               */
    dma->count = n;                    /* bytes to move                    */
    dma->ctrl = DMA_START | DMA_IRQ_ON_DONE;
    /* CPU returns to other work; an interrupt signals completion          */
}`,
    python: `from collections import deque

class Spooler:
    def __init__(self, pages_per_tick=1):
        self.queue, self.speed, self.current = deque(), pages_per_tick, None
    def submit(self, job):            # app returns immediately
        self.queue.append(dict(job, printed=0))
    def tick(self):
        if not self.current and self.queue:
            self.current = self.queue.popleft()
        if self.current:
            self.current["printed"] += self.speed
            if self.current["printed"] >= self.current["pages"]:
                done, self.current = self.current, None
                return done["id"]`,
  },
  virt: {
    c: `/* Simplified hypervisor admission control (educational) */
typedef struct { int vcpus; int ram_mb; int running; } vm_t;
int can_start(vm_t *vms, int n, int k, int cores, int host_ram_mb, int reserved_mb) {
    int used_ram = reserved_mb, vcpus = 0;
    for (int i = 0; i < n; i++) if (vms[i].running) { used_ram += vms[i].ram_mb; vcpus += vms[i].vcpus; }
    if (used_ram + vms[k].ram_mb > host_ram_mb) return 0;      /* no RAM overcommit */
    if ((vcpus + vms[k].vcpus) > 4 * cores) return 0;          /* 4:1 vCPU limit    */
    return 1;
}`,
    python: `def host_usage(host, vms):
    reserved = host["hypervisor_gb"] + (host["host_os_gb"] if host["type"] == 2 else 0)
    running = [v for v in vms if v["running"]]
    ram = reserved + sum(v["ram_gb"] for v in running)
    vcpus = sum(v["vcpus"] for v in running)
    return {"free_gb": host["ram_gb"] - ram, "overcommit": vcpus / host["cores"]}

# Containers: same kernel, isolated with namespaces + cgroups
#   docker run --cpus=1.5 --memory=512m nginx`,
  },
  fundamentals: {
    c: `/* A system call from user space (educational, x86-64 Linux) */
#include <unistd.h>
#include <fcntl.h>
int main(void) {
    int fd = open("notes.txt", O_RDONLY);  /* libc wrapper → syscall #2 → trap */
    char buf[64];
    ssize_t n = read(fd, buf, sizeof buf); /* kernel copies data to user buffer */
    write(1, buf, n);                      /* fd 1 = stdout                     */
    close(fd);
    return 0;
}`,
    python: `import os

fd = os.open("notes.txt", os.O_RDONLY)   # each call traps into the kernel
data = os.read(fd, 64)
os.write(1, data)
os.close(fd)

# Interrupt handling, conceptually:
def on_interrupt(cpu, vector_table, irq):
    saved = cpu.save_state()          # PC, flags, registers
    cpu.mode = "kernel"
    vector_table[irq]()               # run the handler
    cpu.restore_state(saved)          # resume the interrupted program
    cpu.mode = "user"`,
  },
};
