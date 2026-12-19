import { describe, expect, it } from 'vitest';
import { availableEvents, canTransition, contextSwitchTrace, createPCB, transition } from './index';
import { createRng } from '@/utils/random';

describe('process state machine', () => {
  it('follows the five-state model', () => {
    let s = transition('new', 'admit');
    expect(s).toBe('ready');
    s = transition(s, 'dispatch');
    expect(s).toBe('running');
    s = transition(s, 'io_request');
    expect(s).toBe('waiting');
    s = transition(s, 'io_complete');
    expect(s).toBe('ready');
    s = transition(transition(s, 'dispatch'), 'preempt');
    expect(s).toBe('ready');
    expect(transition(transition(s, 'dispatch'), 'exit')).toBe('terminated');
  });

  it('rejects invalid transitions (waiting → running is not allowed)', () => {
    expect(canTransition('waiting', 'dispatch')).toBe(false);
    expect(() => transition('waiting', 'dispatch')).toThrow(/Invalid transition/);
    expect(() => transition('new', 'exit')).toThrow();
    expect(availableEvents('terminated')).toEqual([]);
    expect(availableEvents('running').sort()).toEqual(['exit', 'io_request', 'preempt']);
  });

  it('context switch saves A and restores B', () => {
    const rng = createRng(1);
    const a = createPCB(1, 'A', rng);
    const b = createPCB(2, 'B', rng);
    const t = contextSwitchTrace(a, b, 3);
    const save = t.find((s) => s.state.phase === 'save-A')!;
    const run = t.find((s) => s.state.phase === 'running-A' && s.step > 0)!;
    expect(save.state.pcbA.registers).toEqual(run.state.cpu);
    expect(save.state.pcbA.registers.PC).toBe(a.registers.PC + 12);
    const load = t.find((s) => s.state.phase === 'load-B')!;
    expect(load.state.cpu).toEqual(b.registers);
    expect(load.state.pcbB.state).toBe('running');
  });
});

import { createTree, forkCount, treeExit, treeFork, treeWait } from './index';
describe('process tree', () => {
  it('child exit creates a zombie that wait() reaps', () => {
    let t = treeFork(createTree(), 100);
    const child = t.procs[t.procs.length - 1].pid;
    t = treeExit(t, child, 3);
    expect(t.procs.find((p) => p.pid === child)?.status).toBe('zombie');
    t = treeWait(t, 100);
    expect(t.procs.find((p) => p.pid === child)).toBeUndefined();
  });
  it('parent exit orphans children; init adopts and reaps them', () => {
    let t = treeFork(createTree(), 100);
    const child = t.nextPid - 1;
    t = treeFork(t, child);
    const grandchild = t.nextPid - 1;
    t = treeExit(t, child);
    expect(t.procs.find((p) => p.pid === grandchild)?.ppid).toBe(1);
    expect(t.procs.find((p) => p.pid === child)?.status).toBe('zombie'); // parent (shell) has not waited
    t = treeExit(t, grandchild);
    expect(t.procs.find((p) => p.pid === grandchild)).toBeUndefined(); // init reaps immediately
  });
  it('fork count and errors', () => {
    expect(forkCount(3)).toBe(8);
    expect(() => treeExit(createTree(), 1)).toThrow();
  });
});
