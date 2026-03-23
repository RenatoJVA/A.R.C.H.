import './index.css'
import { DockingForm } from './features/docking/DockingForm'
import { JobList }     from './features/jobs/JobList'
import { useJobs }     from './features/jobs/useJobs'

export default function App() {
  const { jobs, loading, error, addJob, removeJob } = useJobs()

  const running = jobs.filter((j) => j.status === 'running').length

  return (
    <div className="min-h-screen bg-nova-base font-sans text-nova-primary">

      {/* ── header ───────────────────────────────────── */}
      <header className="border-b border-nova-border bg-nova-surface sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* wordmark */}
            <span className="text-sm font-semibold tracking-tight text-nova-primary">
              ARCH <span className="text-nova-muted font-normal">· Docking</span>
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-nova-muted font-mono">
            {running > 0 && (
              <span className="flex items-center gap-1.5 text-nova-accent">
                <span className="w-1.5 h-1.5 rounded-full bg-nova-accent animate-pulse inline-block" />
                {running} en curso
              </span>
            )}
            <span>{jobs.length} job{jobs.length !== 1 ? 's' : ''}</span>
          </div>
        </div>
      </header>

      {/* ── main ─────────────────────────────────────── */}
      <main className="max-w-5xl mx-auto px-6 py-8 flex flex-col gap-6">

        {/* — New Job ———————————————————————————————————*/}
        <section aria-labelledby="section-new-job">
          <div className="rounded-lg border border-nova-border bg-nova-card overflow-hidden">
            <div className="border-b border-nova-border px-5 py-3.5">
              <h2 id="section-new-job" className="text-xs font-semibold text-nova-muted uppercase tracking-widest">
                Nuevo Job
              </h2>
            </div>
            <div className="p-5">
              <DockingForm onJobCreated={addJob} />
            </div>
          </div>
        </section>

        {/* — Jobs ——————————————————————————————————————*/}
        <section aria-labelledby="section-jobs">
          <div className="rounded-lg border border-nova-border bg-nova-card overflow-hidden">
            <div className="border-b border-nova-border px-5 py-3.5 flex items-center justify-between">
              <h2 id="section-jobs" className="text-xs font-semibold text-nova-muted uppercase tracking-widest">
                Jobs
              </h2>
              <span className="text-xs text-nova-dim font-mono">actualiza cada 3 s</span>
            </div>
            <div className="p-5">
              <JobList
                jobs={jobs}
                loading={loading}
                error={error}
                onDeleted={removeJob}
              />
            </div>
          </div>
        </section>
      </main>

      {/* ── footer ───────────────────────────────────── */}
      <footer className="border-t border-nova-border mt-8 py-4 text-center text-xs text-nova-dim font-mono">
        AutoDock Vina · meeko · RDKit
      </footer>
    </div>
  )
}
