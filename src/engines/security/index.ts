export type Op = 'r' | 'w' | 'x';

export interface SimUser {
  name: string;
  groups: string[];
  isRoot?: boolean;
}

export interface SimFile {
  name: string;
  owner: string;
  group: string;
  mode: number;
  type?: 'file' | 'dir';
}

export interface AccessDecision {
  granted: boolean;
  matchedClass: 'root' | 'owner' | 'group' | 'other';
  bits: string;
  reasons: string[];
}

const BIT: Record<Op, number> = { r: 4, w: 2, x: 1 };
const OP_NAME: Record<Op, string> = { r: 'read', w: 'write', x: 'execute' };

export function parseMode(text: string): number | null {
  const t = text.trim();
  if (/^[0-7]{3}$/.test(t)) return parseInt(t, 8);
  if (/^[r-][w-][x-][r-][w-][x-][r-][w-][x-]$/.test(t)) {
    let m = 0;
    for (let i = 0; i < 9; i++) if (t[i] !== '-') m |= 1 << (8 - i);
    return m;
  }
  return null;
}

export function rwx(bits: number): string {
  return `${bits & 4 ? 'r' : '-'}${bits & 2 ? 'w' : '-'}${bits & 1 ? 'x' : '-'}`;
}

/**
 * UNIX-style permission check. Only ONE class applies: owner if the user owns the file,
 * otherwise group if the user is in the file's group, otherwise other.
 * Root bypasses read/write checks; execute requires at least one x bit.
 */
export function checkAccess(user: SimUser, file: SimFile, op: Op): AccessDecision {
  const owner = (file.mode >> 6) & 7;
  const group = (file.mode >> 3) & 7;
  const other = file.mode & 7;
  const reasons: string[] = [`${user.name} requests ${OP_NAME[op]} on ${file.name} (mode ${file.mode.toString(8).padStart(3, '0')} = ${rwx(owner)}${rwx(group)}${rwx(other)}, owner ${file.owner}, group ${file.group}).`];
  if (user.isRoot) {
    const any = (owner | group | other) & 1;
    const granted = op !== 'x' || any === 1;
    reasons.push(granted ? 'User is root (UID 0): the kernel bypasses read/write permission checks.' : 'Root still needs at least one execute bit set to execute a file.');
    return { granted, matchedClass: 'root', bits: rwx(owner | group | other), reasons };
  }
  let cls: AccessDecision['matchedClass'];
  let bits: number;
  if (user.name === file.owner) {
    cls = 'owner';
    bits = owner;
    reasons.push(`${user.name} owns the file → only the OWNER bits (${rwx(owner)}) are checked.`);
  } else if (user.groups.includes(file.group)) {
    cls = 'group';
    bits = group;
    reasons.push(`${user.name} is in group "${file.group}" → only the GROUP bits (${rwx(group)}) are checked.`);
  } else {
    cls = 'other';
    bits = other;
    reasons.push(`${user.name} is neither the owner nor in group "${file.group}" → the OTHER bits (${rwx(other)}) are checked.`);
  }
  const granted = (bits & BIT[op]) !== 0;
  reasons.push(granted ? `The ${op} bit is set → ACCESS GRANTED.` : `The ${op} bit is NOT set → PERMISSION DENIED (EACCES).`);
  return { granted, matchedClass: cls, bits: rwx(bits), reasons };
}

/* ───────────────────────── Access control matrix ───────────────────────── */

export type Right = 'read' | 'write' | 'execute' | 'owner' | 'switch';

export interface AccessMatrix {
  domains: string[];
  objects: string[];
  cells: Record<string, Right[]>; // key `${domain}|${object}`
}

export function matrixCheck(m: AccessMatrix, domain: string, object: string, right: Right): { granted: boolean; reason: string } {
  const rights = m.cells[`${domain}|${object}`] ?? [];
  const granted = rights.includes(right);
  return { granted, reason: granted ? `Matrix entry (${domain}, ${object}) = {${rights.join(', ')}} contains "${right}" → allowed.` : `Matrix entry (${domain}, ${object}) = {${rights.join(', ') || '∅'}} does not contain "${right}" → denied.` };
}

/** Derives an access-control list (column) and a capability list (row) from the matrix. */
export function aclFor(m: AccessMatrix, object: string): { domain: string; rights: Right[] }[] {
  return m.domains.map((d) => ({ domain: d, rights: m.cells[`${d}|${object}`] ?? [] })).filter((e) => e.rights.length);
}

export function capabilitiesFor(m: AccessMatrix, domain: string): { object: string; rights: Right[] }[] {
  return m.objects.map((o) => ({ object: o, rights: m.cells[`${domain}|${o}`] ?? [] })).filter((e) => e.rights.length);
}
