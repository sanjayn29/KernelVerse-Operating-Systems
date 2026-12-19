import { describe, expect, it } from 'vitest';
import { compareDisk, runDisk, TEXTBOOK_DISK, validateDisk } from './index';

describe('disk scheduling — textbook queue 98,183,37,122,14,124,65,67 head 53', () => {
  it('FCFS = 640', () => expect(runDisk('FCFS', TEXTBOOK_DISK).totalMovement).toBe(640));
  it('SSTF = 236', () => {
    const r = runDisk('SSTF', TEXTBOOK_DISK);
    expect(r.totalMovement).toBe(236);
    expect(r.order).toEqual([65, 67, 37, 14, 98, 122, 124, 183]);
  });
  it('SCAN toward 0 = 236', () => {
    const r = runDisk('SCAN', { ...TEXTBOOK_DISK, direction: 'down' });
    expect(r.totalMovement).toBe(236);
    expect(r.path).toEqual([53, 37, 14, 0, 65, 67, 98, 122, 124, 183]);
  });
  it('SCAN toward 199 = 331', () => expect(runDisk('SCAN', TEXTBOOK_DISK).totalMovement).toBe(146 + 185));
  it('C-SCAN up = 382 with return, 183 without', () => {
    expect(runDisk('CSCAN', TEXTBOOK_DISK).totalMovement).toBe(382);
    expect(runDisk('CSCAN', { ...TEXTBOOK_DISK, countReturn: false }).totalMovement).toBe(183);
  });
  it('LOOK up = 299', () => expect(runDisk('LOOK', TEXTBOOK_DISK).totalMovement).toBe(299));
  it('C-LOOK up = 322 with return, 153 without', () => {
    const r = runDisk('CLOOK', TEXTBOOK_DISK);
    expect(r.totalMovement).toBe(322);
    expect(r.order).toEqual([65, 67, 98, 122, 124, 183, 14, 37]);
    expect(runDisk('CLOOK', { ...TEXTBOOK_DISK, countReturn: false }).totalMovement).toBe(153);
  });
  it('every algorithm services every request exactly once', () => {
    for (const r of compareDisk(TEXTBOOK_DISK)) {
      expect([...r.order].sort((a, b) => a - b)).toEqual([...TEXTBOOK_DISK.requests].sort((a, b) => a - b));
      expect(r.trace[r.trace.length - 1].state.pending).toEqual([]);
      expect(r.averageMovement).toBeCloseTo(r.totalMovement / 8);
    }
  });
  it('rejects invalid cylinder values', () => {
    expect(validateDisk({ ...TEXTBOOK_DISK, requests: [10, 250] })).not.toHaveLength(0);
    expect(validateDisk({ ...TEXTBOOK_DISK, head: -1 })).not.toHaveLength(0);
    expect(() => runDisk('FCFS', { ...TEXTBOOK_DISK, requests: [] })).toThrow();
    expect(() => runDisk('SSTF', { ...TEXTBOOK_DISK, requests: [1.5] })).toThrow();
  });
  it('C-SCAN / C-LOOK downward', () => {
    expect(runDisk('CSCAN', { ...TEXTBOOK_DISK, direction: 'down' }).path).toEqual([53, 37, 14, 0, 199, 183, 124, 122, 98, 67, 65]);
    expect(runDisk('CLOOK', { ...TEXTBOOK_DISK, direction: 'down' }).order).toEqual([37, 14, 183, 124, 122, 98, 67, 65]);
  });
});
