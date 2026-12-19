import { TraceRecorder, type Trace } from '@/types/trace';
import { createRng } from '@/utils/random';

/* ───────────────────────── File allocation on a block disk ───────────────────────── */

export type FileAllocMethod = 'contiguous' | 'linked' | 'indexed';

export interface DiskBlock {
  file: string | null;
  /** linked: next block index; indexed: undefined */
  next: number | null;
  role: 'data' | 'index' | null;
}

export interface FileEntry {
  name: string;
  size: number; // in data blocks
  start: number; // contiguous/linked: first data block; indexed: index block
  blocks: number[]; // data blocks in logical order
  indexBlock: number | null;
}

export interface DiskState {
  method: FileAllocMethod;
  blocks: DiskBlock[];
  files: FileEntry[];
}

export interface FileOpResult {
  ok: boolean;
  state: DiskState;
  message: string;
  touched: number[];
}

export function createDisk(method: FileAllocMethod, size: number): DiskState {
  if (!Number.isInteger(size) || size < 8 || size > 256) throw new Error('Disk size must be 8–256 blocks.');
  return { method, blocks: Array.from({ length: size }, () => ({ file: null, next: null, role: null })), files: [] };
}

const cloneDisk = (d: DiskState): DiskState => ({ method: d.method, blocks: d.blocks.map((b) => ({ ...b })), files: d.files.map((f) => ({ ...f, blocks: [...f.blocks] })) });

export function freeBlocks(d: DiskState): number[] {
  return d.blocks.map((b, i) => (b.file === null ? i : -1)).filter((i) => i >= 0);
}

/**
 * Creates a file of `size` data blocks.
 * Contiguous: first-fit run of consecutive free blocks.
 * Linked / indexed: free blocks chosen pseudo-randomly with a seed (mimicking a fragmented free list).
 */
export function createFile(disk: DiskState, name: string, size: number, seed = 1): FileOpResult {
  const trimmed = name.trim();
  if (!trimmed) return { ok: false, state: disk, message: 'File name is required.', touched: [] };
  if (disk.files.some((f) => f.name === trimmed)) return { ok: false, state: disk, message: `A file named "${trimmed}" already exists.`, touched: [] };
  if (!Number.isInteger(size) || size < 1 || size > 64) return { ok: false, state: disk, message: 'File size must be 1–64 blocks.', touched: [] };
  const d = cloneDisk(disk);
  const free = freeBlocks(d);
  const needed = size + (d.method === 'indexed' ? 1 : 0);
  if (free.length < needed) return { ok: false, state: disk, message: `Not enough free blocks: need ${needed}, have ${free.length}.`, touched: [] };
  if (d.method === 'contiguous') {
    let run = 0;
    let start = -1;
    for (let i = 0; i < d.blocks.length; i++) {
      run = d.blocks[i].file === null ? run + 1 : 0;
      if (run === size) {
        start = i - size + 1;
        break;
      }
    }
    if (start < 0) return { ok: false, state: disk, message: `No run of ${size} consecutive free blocks exists (${free.length} free in total) — external fragmentation. Contiguous allocation needs compaction here.`, touched: [] };
    const blocks = Array.from({ length: size }, (_, k) => start + k);
    blocks.forEach((b) => (d.blocks[b] = { file: trimmed, next: null, role: 'data' }));
    d.files.push({ name: trimmed, size, start, blocks, indexBlock: null });
    return { ok: true, state: d, message: `Directory entry: ${trimmed} → start ${start}, length ${size}. Blocks ${start}–${start + size - 1} are consecutive.`, touched: blocks };
  }
  const rng = createRng(seed);
  const pool = [...free];
  const pick = () => pool.splice(Math.floor(rng() * pool.length), 1)[0];
  if (d.method === 'linked') {
    const blocks = Array.from({ length: size }, pick);
    blocks.forEach((b, k) => (d.blocks[b] = { file: trimmed, next: k + 1 < blocks.length ? blocks[k + 1] : null, role: 'data' }));
    d.files.push({ name: trimmed, size, start: blocks[0], blocks, indexBlock: null });
    return { ok: true, state: d, message: `Directory entry: ${trimmed} → start ${blocks[0]}, end ${blocks[blocks.length - 1]}. Each block stores a pointer to the next: ${blocks.join(' → ')} → nil.`, touched: blocks };
  }
  const indexBlock = pick();
  const blocks = Array.from({ length: size }, pick);
  d.blocks[indexBlock] = { file: trimmed, next: null, role: 'index' };
  blocks.forEach((b) => (d.blocks[b] = { file: trimmed, next: null, role: 'data' }));
  d.files.push({ name: trimmed, size, start: indexBlock, blocks, indexBlock });
  return { ok: true, state: d, message: `Directory entry: ${trimmed} → index block ${indexBlock}. The index block lists data blocks [${blocks.join(', ')}].`, touched: [indexBlock, ...blocks] };
}

export function deleteFile(disk: DiskState, name: string): FileOpResult {
  const f = disk.files.find((x) => x.name === name);
  if (!f) return { ok: false, state: disk, message: `File "${name}" not found.`, touched: [] };
  const d = cloneDisk(disk);
  const touched = [...(f.indexBlock !== null ? [f.indexBlock] : []), ...f.blocks];
  touched.forEach((b) => (d.blocks[b] = { file: null, next: null, role: null }));
  d.files = d.files.filter((x) => x.name !== name);
  return { ok: true, state: d, message: `Deleted ${name}: ${touched.length} block(s) returned to the free list.`, touched };
}

/** Blocks that must be read (in order) to access logical data block k of a file. */
export function accessPath(disk: DiskState, name: string, k: number): number[] {
  const f = disk.files.find((x) => x.name === name);
  if (!f) throw new Error(`File "${name}" not found.`);
  if (!Number.isInteger(k) || k < 0 || k >= f.size) throw new Error(`Block index must be 0–${f.size - 1}.`);
  if (disk.method === 'contiguous') return [f.start + k];
  if (disk.method === 'linked') return f.blocks.slice(0, k + 1);
  return [f.indexBlock as number, f.blocks[k]];
}

export function fileStats(d: DiskState) {
  const free = freeBlocks(d);
  let largestRun = 0;
  let run = 0;
  for (const b of d.blocks) {
    run = b.file === null ? run + 1 : 0;
    largestRun = Math.max(largestRun, run);
  }
  const overhead = d.method === 'indexed' ? d.files.length : 0;
  return {
    total: d.blocks.length,
    used: d.blocks.length - free.length,
    free: free.length,
    largestFreeRun: largestRun,
    overheadBlocks: overhead,
    files: d.files.length,
  };
}

export function readFileTrace(disk: DiskState, name: string): Trace<{ reading: number | null; path: number[] }> {
  const f = disk.files.find((x) => x.name === name);
  if (!f) throw new Error(`File "${name}" not found.`);
  const rec = new TraceRecorder<{ reading: number | null; path: number[] }>();
  const path: number[] = [];
  if (disk.method === 'indexed') {
    path.push(f.indexBlock as number);
    rec.push({ time: 0, state: { reading: f.indexBlock, path: [...path] }, decision: `Read index block ${f.indexBlock}`, explanation: 'The index block is read first; it contains the addresses of every data block.', active: [`b${f.indexBlock}`] });
  }
  f.blocks.forEach((b, k) => {
    path.push(b);
    rec.push({ time: rec.length, state: { reading: b, path: [...path] }, decision: `Read data block ${k} @ ${b}`, explanation: disk.method === 'contiguous' ? `Block ${k} is at start + ${k} = ${b}. Sequential and random access are both cheap.` : disk.method === 'linked' ? `Block ${k} is at ${b}. ${k + 1 < f.blocks.length ? `It stores the pointer to block ${f.blocks[k + 1]}.` : 'Its pointer is nil — end of file.'}` : `The index says block ${k} is at ${b}.`, active: [`b${b}`] });
  });
  return rec.done();
}

/* ───────────────────────── Virtual file system tree ───────────────────────── */

export interface FsNode {
  id: number; // also the inode number
  name: string;
  type: 'file' | 'dir';
  parent: number | null;
  children: number[];
  size: number; // bytes
  content: string;
  blocks: number[];
  owner: string;
  group: string;
  mode: number; // octal permissions, e.g. 0o644
  created: number;
  modified: number;
}

export interface FileSystem {
  nodes: Record<number, FsNode>;
  nextId: number;
  blockSize: number;
  bitmap: boolean[]; // true = used
}

export function createFileSystem(totalBlocks = 64, blockSize = 512, clock = 0): FileSystem {
  const fs: FileSystem = { nodes: {}, nextId: 2, blockSize, bitmap: Array(totalBlocks).fill(false) };
  fs.nodes[1] = { id: 1, name: '/', type: 'dir', parent: null, children: [], size: 0, content: '', blocks: [], owner: 'root', group: 'root', mode: 0o755, created: clock, modified: clock };
  return fs;
}

const cloneFs = (fs: FileSystem): FileSystem => ({ ...fs, nodes: Object.fromEntries(Object.entries(fs.nodes).map(([k, n]) => [k, { ...n, children: [...n.children], blocks: [...n.blocks] }])), bitmap: [...fs.bitmap] });

export const NAME_RE = /^[A-Za-z0-9._-]{1,32}$/;

export function resolvePath(fs: FileSystem, path: string, cwd = 1): number | null {
  const parts = path.split('/').filter(Boolean);
  let cur: number | null = path.startsWith('/') ? 1 : cwd;
  for (const p of parts) {
    if (cur === null) return null;
    const node: FsNode = fs.nodes[cur];
    if (p === '.') continue;
    if (p === '..') {
      cur = node.parent ?? 1;
      continue;
    }
    if (node.type !== 'dir') return null;
    cur = node.children.find((c) => fs.nodes[c].name === p) ?? null;
  }
  return cur;
}

export function pathOf(fs: FileSystem, id: number): string {
  const parts: string[] = [];
  let cur: number | null = id;
  while (cur !== null && cur !== 1) {
    parts.unshift(fs.nodes[cur].name);
    cur = fs.nodes[cur].parent;
  }
  return '/' + parts.join('/');
}

type FsResult = { ok: true; fs: FileSystem; id: number; message: string } | { ok: false; error: string };

function allocBlocks(fs: FileSystem, count: number): number[] | null {
  const out: number[] = [];
  for (let i = 0; i < fs.bitmap.length && out.length < count; i++) if (!fs.bitmap[i]) out.push(i);
  if (out.length < count) return null;
  out.forEach((b) => (fs.bitmap[b] = true));
  return out;
}

export function createNode(fs0: FileSystem, parentId: number, name: string, type: 'file' | 'dir', opts: { content?: string; owner?: string; clock?: number; size?: number } = {}): FsResult {
  const parent = fs0.nodes[parentId];
  if (!parent || parent.type !== 'dir') return { ok: false, error: 'Parent is not a directory.' };
  if (!NAME_RE.test(name)) return { ok: false, error: `Invalid name "${name}". Use 1–32 letters, digits, dot, dash or underscore.` };
  if (parent.children.some((c) => fs0.nodes[c].name === name)) return { ok: false, error: `"${name}" already exists in ${pathOf(fs0, parentId)}.` };
  const fs = cloneFs(fs0);
  const content = opts.content ?? '';
  const size = type === 'file' ? Math.max(content.length, opts.size ?? 0) : 0;
  const need = type === 'file' ? Math.ceil(size / fs.blockSize) : 1;
  const blocks = allocBlocks(fs, need);
  if (!blocks) return { ok: false, error: 'Disk full: no free blocks.' };
  const id = fs.nextId++;
  const clock = opts.clock ?? 0;
  fs.nodes[id] = { id, name, type, parent: parentId, children: [], size, content, blocks, owner: opts.owner ?? 'student', group: 'users', mode: type === 'dir' ? 0o755 : 0o644, created: clock, modified: clock };
  fs.nodes[parentId].children.push(id);
  fs.nodes[parentId].modified = clock;
  return { ok: true, fs, id, message: `Created ${type === 'dir' ? 'directory' : 'file'} ${pathOf(fs, id)} (inode ${id}, blocks [${blocks.join(', ') || '—'}]).` };
}

export function writeFile(fs0: FileSystem, id: number, content: string, clock = 0): FsResult {
  const n = fs0.nodes[id];
  if (!n || n.type !== 'file') return { ok: false, error: 'Not a file.' };
  const fs = cloneFs(fs0);
  fs.nodes[id].blocks.forEach((b) => (fs.bitmap[b] = false));
  const blocks = allocBlocks(fs, Math.ceil(content.length / fs.blockSize));
  if (!blocks) return { ok: false, error: 'Disk full.' };
  Object.assign(fs.nodes[id], { content, size: content.length, blocks, modified: clock });
  return { ok: true, fs, id, message: `Wrote ${content.length} bytes to ${pathOf(fs, id)}.` };
}

export function renameNode(fs0: FileSystem, id: number, name: string): FsResult {
  if (id === 1) return { ok: false, error: 'Cannot rename the root directory.' };
  const n = fs0.nodes[id];
  if (!n) return { ok: false, error: 'No such file or directory.' };
  if (!NAME_RE.test(name)) return { ok: false, error: `Invalid name "${name}".` };
  const siblings = fs0.nodes[n.parent!].children.filter((c) => c !== id);
  if (siblings.some((c) => fs0.nodes[c].name === name)) return { ok: false, error: `"${name}" already exists here.` };
  const fs = cloneFs(fs0);
  fs.nodes[id].name = name;
  return { ok: true, fs, id, message: `Renamed to ${name}. Only the directory entry changes — the inode (${id}) and data blocks stay put.` };
}

export function isAncestor(fs: FileSystem, ancestor: number, id: number): boolean {
  let cur: number | null = id;
  while (cur !== null) {
    if (cur === ancestor) return true;
    cur = fs.nodes[cur].parent;
  }
  return false;
}

export function moveNode(fs0: FileSystem, id: number, newParent: number): FsResult {
  if (id === 1) return { ok: false, error: 'Cannot move the root directory.' };
  const n = fs0.nodes[id];
  const p = fs0.nodes[newParent];
  if (!n || !p) return { ok: false, error: 'No such file or directory.' };
  if (p.type !== 'dir') return { ok: false, error: 'Destination is not a directory.' };
  if (isAncestor(fs0, id, newParent)) return { ok: false, error: 'Cannot move a directory into itself or one of its subdirectories.' };
  if (p.children.some((c) => fs0.nodes[c].name === n.name && c !== id)) return { ok: false, error: `"${n.name}" already exists in the destination.` };
  const fs = cloneFs(fs0);
  const old = fs.nodes[n.parent!];
  old.children = old.children.filter((c) => c !== id);
  fs.nodes[newParent].children.push(id);
  fs.nodes[id].parent = newParent;
  return { ok: true, fs, id, message: `Moved to ${pathOf(fs, id)}. A move within one file system only rewrites directory entries; data blocks are not copied.` };
}

export function deleteNode(fs0: FileSystem, id: number): FsResult {
  if (id === 1) return { ok: false, error: 'Cannot delete the root directory.' };
  const n = fs0.nodes[id];
  if (!n) return { ok: false, error: 'No such file or directory.' };
  const fs = cloneFs(fs0);
  let freedBlocks = 0;
  let count = 0;
  const rm = (nid: number) => {
    const node = fs.nodes[nid];
    node.children.forEach(rm);
    node.blocks.forEach((b) => (fs.bitmap[b] = false));
    freedBlocks += node.blocks.length;
    count += 1;
    delete fs.nodes[nid];
  };
  const parent = fs.nodes[n.parent!];
  parent.children = parent.children.filter((c) => c !== id);
  rm(id);
  return { ok: true, fs, id, message: `Deleted ${count} item(s); ${freedBlocks} block(s) marked free in the bitmap.` };
}

export function modeString(mode: number, type: 'file' | 'dir' = 'file'): string {
  const s = ['r', 'w', 'x'];
  let out = type === 'dir' ? 'd' : '-';
  for (let i = 8; i >= 0; i--) out += mode & (1 << i) ? s[(8 - i) % 3] : '-';
  return out;
}

export function chmodNode(fs0: FileSystem, id: number, mode: number): FsResult {
  if (!fs0.nodes[id]) return { ok: false, error: 'No such file or directory.' };
  if (!Number.isInteger(mode) || mode < 0 || mode > 0o777) return { ok: false, error: 'Mode must be an octal value from 000 to 777.' };
  const fs = cloneFs(fs0);
  fs.nodes[id].mode = mode;
  return { ok: true, fs, id, message: `Mode of ${pathOf(fs, id)} set to ${mode.toString(8).padStart(3, '0')} (${modeString(mode, fs.nodes[id].type)}).` };
}
