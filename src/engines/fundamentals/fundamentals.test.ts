import { describe, expect, it } from 'vitest';
import { BOOT_STAGES, bootTrace, interruptTrace, syscallTrace } from './index';

describe('fundamentals traces', () => {
  it('boot follows Power → Firmware → Bootloader → Kernel → Services → UI', () => {
    expect(bootTrace().map((s) => s.active[0])).toEqual(BOOT_STAGES.map((b) => b.id));
  });
  it('system call enters kernel mode and returns to user mode', () => {
    const t = syscallTrace('read', '128');
    expect(t[0].state.mode).toBe('user');
    expect(t.some((s) => s.state.mode === 'kernel')).toBe(true);
    expect(t[t.length - 1].state.mode).toBe('user');
    expect(t[t.length - 1].state.registers.RAX).toMatch(/^128/);
  });
  it('interrupt saves and restores the PC, executing every instruction once', () => {
    const t = interruptTrace('keyboard', 3, 6);
    const last = t[t.length - 1].state;
    expect(last.executed).toEqual([0, 1, 2, 3, 4, 5]);
    const save = t.find((s) => s.state.phase === 'save')!;
    const restore = t.find((s) => s.state.phase === 'restore')!;
    expect(save.state.pc).toBe(restore.state.pc);
    expect(() => interruptTrace('timer', 0)).toThrow();
  });
});
