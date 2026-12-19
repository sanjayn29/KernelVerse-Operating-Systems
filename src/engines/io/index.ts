import { TraceRecorder, type Trace } from '@/types/trace';

/* ───────────────────────── Printer spooling ───────────────────────── */

export interface PrintJob {
  id: string;
  owner: string;
  pages: number;
  submitted: number;
  priority?: number;
}

export interface SpoolState {
  tick: number;
  queue: PrintJob[];
  printing: { job: PrintJob; printed: number } | null;
  done: { job: PrintJob; finished: number }[];
  spoolDisk: number; // pages buffered in the spool directory
}

/** The printer prints `pagesPerTick` pages per tick; jobs are served FIFO (or by priority). */
export function simulateSpooler(jobs: PrintJob[], pagesPerTick: number, policy: 'fifo' | 'priority' = 'fifo'): Trace<SpoolState> {
  if (pagesPerTick < 1 || pagesPerTick > 10) throw new Error('Printer speed must be 1–10 pages per tick.');
  for (const j of jobs) if (!Number.isInteger(j.pages) || j.pages < 1 || j.pages > 100) throw new Error(`${j.id}: pages must be 1–100.`);
  const rec = new TraceRecorder<SpoolState>();
  const pending = [...jobs].sort((a, b) => a.submitted - b.submitted);
  let queue: PrintJob[] = [];
  let printing: SpoolState['printing'] = null;
  const done: SpoolState['done'] = [];
  let tick = 0;
  const snap = (): SpoolState => ({ tick, queue: [...queue], printing: printing ? { job: printing.job, printed: printing.printed } : null, done: [...done], spoolDisk: queue.reduce((a, b) => a + b.pages, 0) + (printing ? printing.job.pages - printing.printed : 0) });
  while ((pending.length || queue.length || printing) && tick < 1000) {
    const ev: string[] = [];
    while (pending.length && pending[0].submitted <= tick) {
      const j = pending.shift()!;
      queue.push(j);
      ev.push(`${j.owner} submits ${j.id} (${j.pages} pages). The application writes it to the spool directory on disk and continues immediately.`);
    }
    if (policy === 'priority') queue = [...queue].sort((a, b) => (a.priority ?? 5) - (b.priority ?? 5) || a.submitted - b.submitted);
    if (!printing && queue.length) {
      const j = queue.shift()!;
      printing = { job: j, printed: 0 };
      ev.push(`The spooler daemon sends ${j.id} to the printer.`);
    }
    if (printing) {
      printing.printed = Math.min(printing.job.pages, printing.printed + pagesPerTick);
      if (printing.printed >= printing.job.pages) {
        done.push({ job: printing.job, finished: tick + 1 });
        ev.push(`${printing.job.id} finished printing.`);
        printing = null;
      }
    }
    rec.push({ time: tick, state: snap(), decision: ev[0] ?? 'Printing', explanation: ev.length ? ev.join(' ') : printing ? `Printing ${printing.job.id}: ${printing.printed}/${printing.job.pages} pages.` : 'Printer idle.', active: printing ? [printing.job.id] : [] });
    tick += 1;
  }
  return rec.done();
}

/* ───────────────────────── PIO vs interrupt vs DMA ───────────────────────── */

export interface IoModelInput {
  bytes: number;
  deviceTimePerByte: number; // µs the device needs per byte
  cpuTimePerByte: number; // µs of CPU work to move one byte
  interruptOverhead: number; // µs to enter/exit an interrupt handler
  dmaSetup: number; // µs to program the DMA controller
  dmaBlockSize: number; // bytes per DMA interrupt (block)
}

export interface IoModelResult {
  method: 'Programmed I/O' | 'Interrupt-driven I/O' | 'DMA';
  totalTime: number;
  cpuBusy: number;
  cpuFree: number;
  interrupts: number;
  explanation: string;
}

/**
 * A simple analytic model (stated assumptions, not measured hardware numbers):
 *  - PIO: CPU busy-waits for each byte → CPU busy for the whole transfer.
 *  - Interrupt-driven: CPU free while the device works; one interrupt per byte.
 *  - DMA: CPU programs the controller once, one interrupt per block.
 */
export function compareIoMethods(i: IoModelInput): IoModelResult[] {
  const deviceTotal = i.bytes * i.deviceTimePerByte;
  const pioBusy = deviceTotal + i.bytes * i.cpuTimePerByte;
  const intBusy = i.bytes * (i.cpuTimePerByte + i.interruptOverhead);
  const blocks = Math.ceil(i.bytes / i.dmaBlockSize);
  const dmaBusy = i.dmaSetup + blocks * i.interruptOverhead;
  const total = (busy: number) => Math.max(deviceTotal, busy);
  return [
    { method: 'Programmed I/O', totalTime: pioBusy, cpuBusy: pioBusy, cpuFree: 0, interrupts: 0, explanation: 'The CPU repeatedly polls the device status register and copies every byte itself. It can do nothing else meanwhile.' },
    { method: 'Interrupt-driven I/O', totalTime: total(intBusy), cpuBusy: intBusy, cpuFree: Math.max(0, total(intBusy) - intBusy), interrupts: i.bytes, explanation: 'The CPU starts the device and runs other work. The device interrupts after each byte; the handler copies it. Many interrupts for large transfers.' },
    { method: 'DMA', totalTime: total(dmaBusy), cpuBusy: dmaBusy, cpuFree: Math.max(0, total(dmaBusy) - dmaBusy), interrupts: blocks, explanation: 'The CPU programs the DMA controller (source, destination, count). The controller moves data directly between device and RAM and interrupts once per block.' },
  ];
}

/* ───────────────────────── Step-by-step transfer traces ───────────────────────── */

export type IoMethod = 'pio' | 'interrupt' | 'dma';

export interface IoTransferState {
  cpu: 'polling' | 'copying' | 'user-work' | 'handler' | 'dma-setup' | 'idle';
  device: 'busy' | 'ready' | 'idle';
  bus: 'cpu' | 'dma' | null;
  transferred: number;
  interrupts: number;
  cpuIoUnits: number; // time units the CPU spent on I/O
  userUnits: number; // time units the CPU spent on other (useful) work
}

/**
 * Discrete-time model of moving `bytes` bytes from a device to memory.
 * The device needs `deviceTicks` ticks to produce each byte. In each tick the CPU does exactly one thing.
 * PIO: CPU polls while the device is busy, then copies the byte (1 tick).
 * Interrupt-driven: CPU runs user work while the device is busy; each ready byte raises an interrupt and the handler copies it (1 tick).
 * DMA: CPU programs the controller (1 tick), then runs user work; the controller copies bytes over the bus and interrupts once per block.
 */
export function ioTransferTrace(method: IoMethod, bytes: number, deviceTicks: number, blockSize = 4): Trace<IoTransferState> {
  if (!Number.isInteger(bytes) || bytes < 1 || bytes > 32) throw new Error('Bytes must be 1–32.');
  if (!Number.isInteger(deviceTicks) || deviceTicks < 1 || deviceTicks > 5) throw new Error('Device time per byte must be 1–5 ticks.');
  if (!Number.isInteger(blockSize) || blockSize < 1 || blockSize > 32) throw new Error('DMA block size must be 1–32 bytes.');
  const rec = new TraceRecorder<IoTransferState>();
  const st: IoTransferState = { cpu: 'idle', device: 'idle', bus: null, transferred: 0, interrupts: 0, cpuIoUnits: 0, userUnits: 0 };
  const push = (t: number, decision: string, explanation: string, active: string[]) => rec.push({ time: t, state: { ...st }, decision, explanation, active, vars: { transferred: st.transferred, interrupts: st.interrupts, cpu_io: st.cpuIoUnits, cpu_user: st.userUnits } });
  push(0, 'Start', `Transfer ${bytes} byte(s); the device needs ${deviceTicks} tick(s) per byte.`, []);
  let t = 0;
  let progress = 0; // ticks of device work done on the current byte
  if (method === 'dma') {
    t += 1;
    st.cpu = 'dma-setup';
    st.cpuIoUnits += 1;
    push(t, 'CPU programs DMA', 'The CPU writes source (device), destination (buffer address) and count into the DMA controller registers, then returns to user work.', ['cpu', 'dma']);
  }
  let sinceBlock = 0;
  while (st.transferred < bytes) {
    if (t > 2000) throw new Error('I/O trace aborted.');
    t += 1;
    if (progress < deviceTicks) {
      progress += 1;
      st.device = 'busy';
      st.bus = null;
      if (method === 'pio') {
        st.cpu = 'polling';
        st.cpuIoUnits += 1;
        push(t, 'CPU polls status', `The CPU reads the device status register: busy (${progress}/${deviceTicks}). It cannot do anything else — busy waiting.`, ['cpu', 'device']);
      } else {
        st.cpu = 'user-work';
        st.userUnits += 1;
        push(t, 'CPU runs other work', `The device works on byte ${st.transferred + 1} (${progress}/${deviceTicks}) while the CPU runs user processes.`, ['device']);
      }
      continue;
    }
    // byte ready
    progress = 0;
    st.device = 'ready';
    st.transferred += 1;
    if (method === 'pio') {
      st.cpu = 'copying';
      st.bus = 'cpu';
      st.cpuIoUnits += 1;
      push(t, `CPU copies byte ${st.transferred}`, `Status says ready: the CPU reads the data register and stores byte ${st.transferred} in memory itself.`, ['cpu', 'bus', 'memory']);
    } else if (method === 'interrupt') {
      st.cpu = 'handler';
      st.bus = 'cpu';
      st.interrupts += 1;
      st.cpuIoUnits += 1;
      push(t, `Interrupt #${st.interrupts}`, `The device raises an interrupt. The CPU saves state, runs the handler which copies byte ${st.transferred} to memory, then resumes the interrupted process.`, ['device', 'cpu', 'bus', 'memory']);
    } else {
      st.cpu = 'user-work';
      st.bus = 'dma';
      st.userUnits += 1;
      sinceBlock += 1;
      const blockDone = sinceBlock === blockSize || st.transferred === bytes;
      if (blockDone) {
        st.interrupts += 1;
        sinceBlock = 0;
      }
      push(t, blockDone ? `DMA block done → interrupt #${st.interrupts}` : `DMA copies byte ${st.transferred}`, blockDone ? `The DMA controller moved byte ${st.transferred} over the bus (cycle stealing) and, its count reached, interrupts the CPU once for the whole block.` : `The DMA controller moves byte ${st.transferred} straight from the device to memory. The CPU keeps running user work.`, ['dma', 'bus', 'memory']);
    }
  }
  st.cpu = 'idle';
  st.device = 'idle';
  st.bus = null;
  push(t + 1, 'Transfer complete', `${bytes} byte(s) moved in ${t} ticks. CPU time spent on I/O: ${st.cpuIoUnits} tick(s); CPU time left for other work: ${st.userUnits} tick(s); interrupts: ${st.interrupts}.`, []);
  return rec.done();
}
