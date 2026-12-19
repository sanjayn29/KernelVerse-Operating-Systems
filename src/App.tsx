import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

const Overview = lazy(() => import('@/pages/Overview/OverviewPage'));
const Fundamentals = lazy(() => import('@/pages/Fundamentals/FundamentalsPage'));
const ProcessManagement = lazy(() => import('@/pages/ProcessManagement/ProcessPage'));
const CPUScheduling = lazy(() => import('@/pages/CPUScheduling/SchedulingPage'));
const Threads = lazy(() => import('@/pages/Threads/ThreadsPage'));
const Synchronization = lazy(() => import('@/pages/Synchronization/SyncPage'));
const Deadlocks = lazy(() => import('@/pages/Deadlocks/DeadlockPage'));
const MemoryManagement = lazy(() => import('@/pages/MemoryManagement/MemoryPage'));
const VirtualMemory = lazy(() => import('@/pages/VirtualMemory/VirtualMemoryPage'));
const FileSystems = lazy(() => import('@/pages/FileSystems/FileSystemsPage'));
const DiskScheduling = lazy(() => import('@/pages/DiskScheduling/DiskPage'));
const IOManagement = lazy(() => import('@/pages/IOManagement/IOPage'));
const Security = lazy(() => import('@/pages/Security/SecurityPage'));
const Virtualization = lazy(() => import('@/pages/Virtualization/VirtualizationPage'));
const Playground = lazy(() => import('@/pages/Playground/PlaygroundPage'));
const Assessment = lazy(() => import('@/pages/Assessment/AssessmentPage'));
const Progress = lazy(() => import('@/pages/Progress/ProgressPage'));
const SettingsPage = lazy(() => import('@/pages/Settings/SettingsPage'));

function Loading() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted" role="status">
      <span className="live-dot mr-2" /> Loading module…
    </div>
  );
}

function NotFound() {
  return (
    <div className="card card-pad mx-auto max-w-lg text-center">
      <h1 className="text-2xl font-semibold">404 — Segmentation fault</h1>
      <p className="mt-2 text-muted">This address is outside every valid segment. The page you requested does not exist.</p>
      <Link to="/" className="btn-primary mt-4">Return to Overview</Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <ErrorBoundary>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/fundamentals" element={<Fundamentals />} />
              <Route path="/process-management" element={<ProcessManagement />} />
              <Route path="/cpu-scheduling" element={<CPUScheduling />} />
              <Route path="/threads" element={<Threads />} />
              <Route path="/synchronization" element={<Synchronization />} />
              <Route path="/deadlocks" element={<Deadlocks />} />
              <Route path="/memory" element={<MemoryManagement />} />
              <Route path="/virtual-memory" element={<VirtualMemory />} />
              <Route path="/file-systems" element={<FileSystems />} />
              <Route path="/disk-scheduling" element={<DiskScheduling />} />
              <Route path="/io" element={<IOManagement />} />
              <Route path="/security" element={<Security />} />
              <Route path="/virtualization" element={<Virtualization />} />
              <Route path="/playground" element={<Playground />} />
              <Route path="/assessment" element={<Assessment />} />
              <Route path="/progress" element={<Progress />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </AppShell>
    </BrowserRouter>
  );
}
