import './index.css'
import { DockingForm } from './features/docking/DockingForm'
import { JobList }     from './features/jobs/JobList'
import { useJobs }     from './features/jobs/useJobs'

export default function App() {
  const { jobs, loading, error, addJob, removeJob } = useJobs()

  const running = jobs.filter((j) => j.status === 'running').length

  return (
    <div className="min-h-screen bg-nova-base font-sans text-nova-primary">
      {/* ── ambient glow ──────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none z-0"
        style={{
          background: [
            'radial-gradient(ellipse at 15% 15%, rgba(99,130,255,0.07) 0%, transparent 55%)',
            'radial-gradient(ellipse at 85% 85%, rgba(167,139,250,0.05) 0%, transparent 55%)',
          ].join(','),
        }}
      />

      {/* ── header ───────────────────────────────────── */}
      <header className="relative z-10 border-b border-nova-border bg-nova-surface/70 backdrop-blur-md sticky top-0">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-nova-accent to-nova-accent-2 flex items-center justify-center text-lg shadow-[0_4px_16px_rgba(99,130,255,0.4)]">
              ⚡
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight">
                NOVA <span className="text-nova-accent">Docking</span>
              </h1>
              <p className="text-xs text-nova-muted leading-none">Molecular Docking Pipeline</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {running > 0 && (
              <div className="flex items-center gap-1.5 text-xs text-nova-accent font-semibold">
                <span className="w-2 h-2 rounded-full bg-nova-accent animate-pulse" />
                {running} corriendo
              </div>
            )}
            <div className="text-xs text-nova-dim font-mono hidden sm:block">
              {jobs.length} job{jobs.length !== 1 ? 's' : ''}
            </div>
          </div>
        </div>
      </header>

      {/* ── main ─────────────────────────────────────── */}
      <main className="relative z-10 max-w-6xl mx-auto px-6 py-8 flex flex-col gap-8">

        {/* — New Job Panel ——————————————————————————— */}
        <section aria-labelledby="section-new-job">
          <div className="rounded-2xl border border-nova-border bg-nova-card/80 backdrop-blur-sm overflow-hidden">
            {/* section header */}
            <div className="border-b border-nova-border px-6 py-4 flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-nova-accent/12 flex items-center justify-center text-nova-accent text-sm">
                ＋
              </div>
              <div>
                <h2 id="section-new-job" className="text-sm font-bold text-nova-primary">
                  Nuevo Job de Docking
                </h2>
                <p className="text-xs text-nova-muted">
                  Arrastra tus archivos y configura los parámetros
                </p>
              </div>
            </div>
            <div className="p-6">
              <DockingForm onJobCreated={addJob} />
            </div>
          </div>
        </section>

        {/* — Jobs Panel ———————————————————————————————— */}
        <section aria-labelledby="section-jobs">
          <div className="rounded-2xl border border-nova-border bg-nova-card/80 backdrop-blur-sm overflow-hidden">
            {/* section header */}
            <div className="border-b border-nova-border px-6 py-4 flex items-center gap-3">
              <div className="w-7 h-7 rounded-lg bg-nova-success/12 flex items-center justify-center text-nova-success text-sm">
                📋
              </div>
              <div>
                <h2 id="section-jobs" className="text-sm font-bold text-nova-primary">
                  Jobs
                </h2>
                <p className="text-xs text-nova-muted">
                  Historial de cálculos · se actualiza cada 3 s
                </p>
              </div>
            </div>
            <div className="p-6">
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
      <footer className="relative z-10 border-t border-nova-border mt-12 py-6 text-center text-xs text-nova-dim">
        NOVA Docking · AutoDock Vina · meeko · RDKit
      </footer>
    </div>
  )
}
