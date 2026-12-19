import { describe, expect, it } from 'vitest';
import { accessPath, chmodNode, createDisk, createFile, createFileSystem, createNode, deleteFile, deleteNode, fileStats, modeString, moveNode, pathOf, renameNode, resolvePath, writeFile } from './index';

describe('file allocation', () => {
  it('contiguous allocation and external fragmentation', () => {
    let d = createDisk('contiguous', 16);
    d = createFile(d, 'a', 4).state;
    d = createFile(d, 'b', 4).state;
    d = createFile(d, 'c', 4).state;
    d = deleteFile(d, 'b').state;
    expect(d.files.find((f) => f.name === 'c')!.blocks).toEqual([8, 9, 10, 11]);
    const fail = createFile(d, 'big', 6);
    expect(fail.ok).toBe(false);
    expect(fail.message).toMatch(/external fragmentation/);
    expect(fileStats(d).free).toBe(8);
    expect(accessPath(d, 'c', 2)).toEqual([10]);
  });

  it('linked allocation follows pointers', () => {
    const d = createFile(createDisk('linked', 32), 'f', 5, 7).state;
    const f = d.files[0];
    for (let k = 0; k < 4; k++) expect(d.blocks[f.blocks[k]].next).toBe(f.blocks[k + 1]);
    expect(d.blocks[f.blocks[4]].next).toBeNull();
    expect(accessPath(d, 'f', 3)).toHaveLength(4);
  });

  it('indexed allocation uses one index block', () => {
    const d = createFile(createDisk('indexed', 32), 'f', 5, 7).state;
    expect(fileStats(d).used).toBe(6);
    expect(accessPath(d, 'f', 4)).toHaveLength(2);
    expect(d.blocks[d.files[0].indexBlock!].role).toBe('index');
  });

  it('validates names, duplicates and capacity', () => {
    const d = createDisk('indexed', 8);
    expect(createFile(d, '', 1).ok).toBe(false);
    expect(createFile(d, 'x', 8).ok).toBe(false); // needs 9 incl. index
    const d2 = createFile(d, 'x', 2).state;
    expect(createFile(d2, 'x', 1).ok).toBe(false);
    expect(deleteFile(d2, 'nope').ok).toBe(false);
  });
});

describe('virtual file system', () => {
  it('creates, resolves, renames, moves and deletes', () => {
    let fs = createFileSystem(32, 512);
    const home = createNode(fs, 1, 'home', 'dir');
    if (!home.ok) throw new Error();
    fs = home.fs;
    const docs = createNode(fs, home.id, 'docs', 'dir');
    if (!docs.ok) throw new Error();
    fs = docs.fs;
    const file = createNode(fs, docs.id, 'notes.txt', 'file', { content: 'x'.repeat(1100) });
    if (!file.ok) throw new Error();
    fs = file.fs;
    expect(fs.nodes[file.id].blocks).toHaveLength(3);
    expect(resolvePath(fs, '/home/docs/notes.txt')).toBe(file.id);
    expect(resolvePath(fs, '../..', docs.id)).toBe(1);
    expect(createNode(fs, docs.id, 'notes.txt', 'file').ok).toBe(false);
    expect(createNode(fs, docs.id, 'bad/name', 'file').ok).toBe(false);

    const ren = renameNode(fs, file.id, 'n.txt');
    if (!ren.ok) throw new Error();
    fs = ren.fs;
    expect(pathOf(fs, file.id)).toBe('/home/docs/n.txt');

    expect(moveNode(fs, home.id, docs.id).ok).toBe(false); // into own subtree
    const mv = moveNode(fs, file.id, 1);
    if (!mv.ok) throw new Error();
    fs = mv.fs;
    expect(pathOf(fs, file.id)).toBe('/n.txt');

    const used = fs.bitmap.filter(Boolean).length;
    const del = deleteNode(fs, home.id);
    if (!del.ok) throw new Error();
    expect(del.fs.bitmap.filter(Boolean).length).toBe(used - 2);
    expect(deleteNode(fs, 1).ok).toBe(false);
  });

  it('write reallocates blocks and chmod validates', () => {
    let fs = createFileSystem(8, 100);
    const f = createNode(fs, 1, 'a', 'file', { content: 'x'.repeat(250) });
    if (!f.ok) throw new Error();
    fs = f.fs;
    const w = writeFile(fs, f.id, 'y'.repeat(50));
    if (!w.ok) throw new Error();
    expect(w.fs.nodes[f.id].blocks).toHaveLength(1);
    expect(writeFile(fs, f.id, 'z'.repeat(5000)).ok).toBe(false);
    expect(chmodNode(fs, f.id, 0o1000).ok).toBe(false);
    expect(modeString(0o754)).toBe('-rwxr-xr--');
    expect(modeString(0o755, 'dir')).toBe('drwxr-xr-x');
  });
});
