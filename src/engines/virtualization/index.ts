export interface Host {
  cores: number;
  ramGB: number;
  hypervisorRamGB: number;
  type: 1 | 2;
  hostOsRamGB: number; // only for type 2
}

export interface VirtualMachine {
  id: string;
  name: string;
  os: string;
  vcpus: number;
  ramGB: number;
  running: boolean;
}

export interface Container {
  id: string;
  name: string;
  ramGB: number;
  cpuShares: number;
  running: boolean;
}

export interface HostUsage {
  reservedRam: number;
  vmRam: number;
  containerRam: number;
  freeRam: number;
  runningVcpus: number;
  cpuOvercommit: number;
  perCoreLoad: number;
  warnings: string[];
}

export const MAX_VCPU_RATIO = 4;

export function hostUsage(host: Host, vms: VirtualMachine[], containers: Container[] = []): HostUsage {
  const reservedRam = host.hypervisorRamGB + (host.type === 2 ? host.hostOsRamGB : 0);
  const vmRam = vms.filter((v) => v.running).reduce((a, v) => a + v.ramGB, 0);
  const containerRam = containers.filter((c) => c.running).reduce((a, c) => a + c.ramGB, 0);
  const runningVcpus = vms.filter((v) => v.running).reduce((a, v) => a + v.vcpus, 0);
  const cpuOvercommit = runningVcpus / host.cores;
  const warnings: string[] = [];
  if (cpuOvercommit > 1) warnings.push(`vCPUs are overcommitted ${cpuOvercommit.toFixed(2)}:1 — the hypervisor time-slices physical cores, so VMs may wait for CPU (steal time).`);
  return { reservedRam, vmRam, containerRam, freeRam: host.ramGB - reservedRam - vmRam - containerRam, runningVcpus, cpuOvercommit, perCoreLoad: Math.min(1, cpuOvercommit), warnings };
}

export function validateVm(host: Host, vms: VirtualMachine[], vm: Omit<VirtualMachine, 'running'>): string[] {
  const e: string[] = [];
  if (!vm.name.trim()) e.push('VM name is required.');
  if (!Number.isInteger(vm.vcpus) || vm.vcpus < 1) e.push('A VM needs at least 1 vCPU.');
  if (vm.vcpus > host.cores) e.push(`A single VM cannot have more vCPUs (${vm.vcpus}) than physical cores (${host.cores}).`);
  if (!(vm.ramGB > 0)) e.push('RAM must be greater than 0.');
  if (vm.ramGB > host.ramGB - host.hypervisorRamGB - (host.type === 2 ? host.hostOsRamGB : 0)) e.push('RAM exceeds what the host can ever provide.');
  if (vms.some((v) => v.name === vm.name.trim())) e.push(`A VM named "${vm.name}" already exists.`);
  return e;
}

/** Can this VM be started without overcommitting RAM or exceeding the vCPU ratio limit? */
export function canStart(host: Host, vms: VirtualMachine[], id: string, containers: Container[] = []): { ok: boolean; reason: string } {
  const vm = vms.find((v) => v.id === id);
  if (!vm) return { ok: false, reason: 'VM not found.' };
  if (vm.running) return { ok: false, reason: `${vm.name} is already running.` };
  const u = hostUsage(host, vms, containers);
  if (vm.ramGB > u.freeRam) return { ok: false, reason: `Not enough free host RAM: ${vm.name} needs ${vm.ramGB} GB, ${u.freeRam.toFixed(1)} GB free. (This simulator does not overcommit RAM.)` };
  if ((u.runningVcpus + vm.vcpus) / host.cores > MAX_VCPU_RATIO) return { ok: false, reason: `Starting ${vm.name} would exceed the ${MAX_VCPU_RATIO}:1 vCPU-to-core limit.` };
  return { ok: true, reason: `${vm.name} started: the hypervisor maps ${vm.ramGB} GB of guest-physical memory onto host memory and schedules ${vm.vcpus} vCPU thread(s) on physical cores.` };
}

/** Distributes physical cores to running vCPUs round-robin (for visualisation). */
export function coreAssignment(host: Host, vms: VirtualMachine[]): { core: number; vcpus: string[] }[] {
  const cores = Array.from({ length: host.cores }, (_, i) => ({ core: i, vcpus: [] as string[] }));
  let k = 0;
  for (const vm of vms.filter((v) => v.running)) for (let c = 0; c < vm.vcpus; c++) cores[k++ % host.cores].vcpus.push(`${vm.name}·v${c}`);
  return cores;
}
