import { describe, expect, it } from 'vitest';
import { canStart, coreAssignment, hostUsage, validateVm, type Host, type VirtualMachine } from './index';

const host: Host = { cores: 4, ramGB: 16, hypervisorRamGB: 1, type: 1, hostOsRamGB: 0 };
const vm = (id: string, vcpus: number, ramGB: number, running = false): VirtualMachine => ({ id, name: id, os: 'Linux', vcpus, ramGB, running });

describe('virtualization resource allocation', () => {
  it('accounts for running VMs only', () => {
    const u = hostUsage(host, [vm('a', 2, 4, true), vm('b', 2, 8)]);
    expect(u.vmRam).toBe(4);
    expect(u.freeRam).toBe(11);
    expect(u.runningVcpus).toBe(2);
  });
  it('refuses to start a VM that would overcommit RAM', () => {
    const vms = [vm('a', 2, 10, true), vm('b', 2, 8)];
    expect(canStart(host, vms, 'b').ok).toBe(false);
    expect(canStart(host, vms, 'a').ok).toBe(false); // already running
  });
  it('allows vCPU overcommit with a warning, up to 4:1', () => {
    const vms = [vm('a', 4, 2, true), vm('b', 4, 2, true), vm('c', 4, 2)];
    expect(canStart(host, vms, 'c').ok).toBe(true);
    expect(hostUsage(host, vms).warnings[0]).toMatch(/overcommitted/);
    const many = [vm('a', 4, 1, true), vm('b', 4, 1, true), vm('c', 4, 1, true), vm('d', 4, 1, true), vm('e', 1, 1)];
    expect(canStart(host, many, 'e').ok).toBe(false);
  });
  it('type 2 hypervisors reserve host OS memory', () => {
    const h2: Host = { ...host, type: 2, hostOsRamGB: 4 };
    expect(hostUsage(h2, []).freeRam).toBe(11);
  });
  it('validates VM definitions', () => {
    expect(validateVm(host, [], { id: 'x', name: '', os: 'L', vcpus: 0, ramGB: 0 })).toHaveLength(3);
    expect(validateVm(host, [], { id: 'x', name: 'big', os: 'L', vcpus: 8, ramGB: 1 })).toHaveLength(1);
  });
  it('assigns vCPUs to cores round-robin', () => {
    const a = coreAssignment(host, [vm('a', 3, 1, true), vm('b', 2, 1, true)]);
    expect(a.map((c) => c.vcpus.length)).toEqual([2, 1, 1, 1]);
  });
});
